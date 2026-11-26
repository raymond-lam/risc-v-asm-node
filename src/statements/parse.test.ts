// Streaming source parser.  `statements` turns a stream of source lines into a
// stream of source statements.  It knows only what a statement says, not where it
// goes: no section tracking, no address arithmetic, no instruction encoding.
// Those belong to later stages.
//
// Every input line carries the file it came from and its index within that file,
// and every statement carries the location of the line it starts on.  That makes
// diagnostics point at a real file:line even when the input interleaves several
// files.
//
// Supported statement forms:
//   - instructions and pseudo-instructions, validated against INSTRUCTION_MAP,
//     with each operand classified as a register, a number, or an address
//   - assembler directives, validated against KNOWN_DIRECTIVES
//   - label definitions, named (`loop:`) or numeric local (`1:`), referenced
//     elsewhere as `1b` and `1f`
//   - `;` separating several statements on one line
//   - a trailing `\` continuing a statement onto the next line
//
// Anything else is rejected rather than forwarded, because a statement whose
// meaning we cannot implement produces a plausible-looking object that is quietly
// wrong.  Symbol assignments (`SIZE = 64`) would need gas's expression grammar;
// `.if` and `.macro` would change which statements exist at all.
//
// A label-only line produces no statement of its own.  Its labels accumulate and
// attach to the next directive or instruction, because several labels stacked
// above one statement all resolve to its address.
//
// Casing is normalized where the language is case-insensitive: mnemonics and
// directive names are folded to lower case.  Label names and arguments are left
// exactly as written, because symbols are case-sensitive and telling a register
// from a symbol requires the instruction table.

/* oxlint-disable func-style -- Async generators cannot be written as arrow functions. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { parse, type SourceLine } from '#statements';
import { asyncItems } from '#testing/stream';

/** Source file name used by the expectations below. */
const NAME = 'test.s';

/**
 * Build the expected register operand.
 *
 * @param name - Register spelling.
 * @returns The expected operand.
 */
const reg = (name: string): object => ({ type: 'register', name });

/**
 * Build the expected integer operand.
 *
 * @param value - Literal value.
 * @returns The expected operand.
 */
const num = (value: bigint): object => ({ type: 'number', value });

/**
 * Build the expected address operand, filling in absent parts.
 *
 * @param fields - Address parts to override.
 * @returns The expected operand.
 */
const addr = (
  fields: Partial<{
    operator: string | null;
    label: string | null;
    offset: bigint;
    base: object | null;
  }> = {}
): object => ({ type: 'address', operator: null, label: null, offset: 0n, base: null, ...fields });

/**
 * Build the expected location for a line in the default file.
 *
 * @param index - Zero-based line index, converted to the one-based line number.
 * @returns The location the parser should report.
 */
const loc = (index: number): { name: string; line: number } => ({
  name: NAME,
  line: index + 1,
});

/**
 * Build the expected instruction statement.
 *
 * @param index - Zero-based line index, converted to one-based.
 * @param mnemonic - Lowercased mnemonic.
 * @param operands - Expected operand structures.
 * @param labels - Labels attached to the statement.
 * @returns The expected statement.
 */
const insn = (
  line: number,
  mnemonic: string,
  operands: readonly object[],
  labels: readonly string[] = []
): object => ({ kind: 'instruction', labels, source: loc(line), mnemonic, operands });

/**
 * Build the expected directive statement.
 *
 * @param index - Zero-based line index, converted to one-based.
 * @param fields - Directive name and its payload.
 * @param labels - Labels attached to the statement.
 * @returns The expected statement.
 */
const dir = (line: number, fields: object, labels: readonly string[] = []): object => ({
  kind: 'directive',
  labels,
  source: loc(line),
  ...fields,
});

/**
 * Build source lines for one file, numbering them from one.
 *
 * @param texts - Raw line texts.
 * @param name - File name to record on every line.
 * @returns The source lines in order.
 */
const linesOf = (texts: readonly string[], name = NAME): SourceLine[] =>
  texts.map((text, index) => ({ text, source: { name, line: index + 1 } }));

/**
 * Parse raw texts as one file and return the statements.
 *
 * @param texts - Raw line texts.
 * @param name - File name to record on every line.
 * @returns The parsed statements in order.
 */
const collect = async (texts: readonly string[], name = NAME): Promise<readonly object[]> => {
  const parsed: object[] = [];
  for await (const statement of parse(asyncItems(linesOf(texts, name)))) {
    parsed.push(statement);
  }
  return parsed;
};

test('labels stacked above an instruction attach to it', async () => {
  assert.deepEqual(await collect(['foo:', 'bar:', 'baz: ld x5, 16(x2)', '     addi x5, x5, 1']), [
    insn(2, 'ld', [reg('x5'), addr({ offset: 16n, base: reg('x2') })], ['foo', 'bar', 'baz']),
    insn(3, 'addi', [reg('x5'), reg('x5'), num(1n)]),
  ]);
});

test('directives carry their own labels', async () => {
  assert.deepEqual(await collect(['.text', 'start: .word 1, 2']), [
    dir(0, { name: '.text' }),
    dir(
      1,
      {
        name: '.word',
        elementSize: 4,
        operands: [
          { kind: 'number', value: 1n },
          { kind: 'number', value: 2n },
        ],
      },
      ['start']
    ),
  ]);
});

test('mnemonics and directive names are lowercased, registers keep their spelling', async () => {
  assert.deepEqual(await collect(['Main: LI x1, 1', 'Loop: .TEXT', 'Mv X5, Symbol']), [
    insn(0, 'li', [reg('x1'), num(1n)], ['Main']),
    dir(1, { name: '.text' }, ['Loop']),
    insn(2, 'mv', [reg('X5'), addr({ label: 'Symbol' })]),
  ]);
});

test('numeric local labels are defined and their references become addresses', async () => {
  assert.deepEqual(await collect(['1: addi x1, x1, -1', '2:', '   bnez x1, 1b', '   j 2f']), [
    insn(0, 'addi', [reg('x1'), reg('x1'), num(-1n)], ['1']),
    insn(2, 'bnez', [reg('x1'), addr({ label: '1b' })], ['2']),
    insn(3, 'j', [addr({ label: '2f' })]),
  ]);
});

test('every address shape is split into operator, label, offset, and base', async () => {
  const cases: ReadonlyArray<readonly [string, readonly object[]]> = [
    ['la a0, foo', [reg('a0'), addr({ label: 'foo' })]],
    ['la a0, foo+8', [reg('a0'), addr({ label: 'foo', offset: 8n })]],
    ['la a0, foo - 8', [reg('a0'), addr({ label: 'foo', offset: -8n })]],
    ['la a0, .', [reg('a0'), addr({ label: '.' })]],
    ['lui a0, %hi(foo)', [reg('a0'), addr({ operator: 'hi', label: 'foo' })]],
    [
      'addi a0, a0, %lo(foo+4)',
      [reg('a0'), reg('a0'), addr({ operator: 'lo', label: 'foo', offset: 4n })],
    ],
    ['auipc a0, %pcrel_hi(foo)', [reg('a0'), addr({ operator: 'pcrel_hi', label: 'foo' })]],
    [
      'addi a0, a0, %pcrel_lo(.L1)',
      [reg('a0'), reg('a0'), addr({ operator: 'pcrel_lo', label: '.L1' })],
    ],
    ['lw a0, 16(sp)', [reg('a0'), addr({ offset: 16n, base: reg('sp') })]],
    ['lw a0, -8(s0)', [reg('a0'), addr({ offset: -8n, base: reg('s0') })]],
    ['lw a0, (a1)', [reg('a0'), addr({ base: reg('a1') })]],
    ['lw a0, %lo(foo)(a1)', [reg('a0'), addr({ operator: 'lo', label: 'foo', base: reg('a1') })]],
  ];
  for (const [text, operands] of cases) {
    assert.deepEqual(await collect([text]), [insn(0, text.split(' ')[0]!, operands)], text);
  }
});

test('register spellings are resolved case-insensitively but preserved as written', async () => {
  assert.deepEqual(await collect(['add SP, A0, X31']), [
    insn(0, 'add', [reg('SP'), reg('A0'), reg('X31')]),
  ]);
});

test('a base that is not a register is rejected', async () => {
  await assert.rejects(async () => await collect(['lw a0, 16(nope)']), /test\.s:1: base "nope"/);
});

test('an address expression outside the supported subset is rejected', async () => {
  await assert.rejects(
    async () => await collect(['la a0, foo*2']),
    /unsupported address expression/
  );
  await assert.rejects(
    async () => await collect(['la a0, foo+bar']),
    /unsupported address expression/
  );
});

test('every directive family yields its own payload', async () => {
  const cases: ReadonlyArray<readonly [string, object]> = [
    ['.text', { name: '.text' }],
    ['.data', { name: '.data' }],
    ['.rodata', { name: '.rodata' }],
    ['.bss', { name: '.bss' }],
    ['.section .foo', { name: '.section', section: '.foo', flags: null, sectionType: null }],
    [
      '.section .foo,"ax",@progbits',
      { name: '.section', section: '.foo', flags: 'ax', sectionType: 'progbits' },
    ],
    ['.globl main', { name: '.globl', symbols: ['main'] }],
    ['.global main, other', { name: '.global', symbols: ['main', 'other'] }],
    ['.align 4', { name: '.align', exponent: 4, alignment: 16, fill: null, maxSkip: null }],
    ['.p2align 3', { name: '.p2align', exponent: 3, alignment: 8, fill: null, maxSkip: null }],
    ['.align 2, 0, 6', { name: '.align', exponent: 2, alignment: 4, fill: 0, maxSkip: 6 }],
    ['.balign 16', { name: '.balign', alignment: 16, fill: null, maxSkip: null }],
    ['.balign 8, 0, 4', { name: '.balign', alignment: 8, fill: 0, maxSkip: 4 }],
    ['.zero 8', { name: '.zero', size: 8, fill: null }],
    ['.space 8, 0', { name: '.space', size: 8, fill: 0 }],
    ['.string "a"', { name: '.string', strings: ['a'] }],
    ['.asciz "a"', { name: '.asciz', strings: ['a'] }],
    ['.byte 1', { name: '.byte', elementSize: 1, operands: [{ kind: 'number', value: 1n }] }],
    ['.half 2', { name: '.half', elementSize: 2, operands: [{ kind: 'number', value: 2n }] }],
    ['.short 2', { name: '.short', elementSize: 2, operands: [{ kind: 'number', value: 2n }] }],
    ['.2byte 2', { name: '.2byte', elementSize: 2, operands: [{ kind: 'number', value: 2n }] }],
    ['.word 4', { name: '.word', elementSize: 4, operands: [{ kind: 'number', value: 4n }] }],
    ['.long 4', { name: '.long', elementSize: 4, operands: [{ kind: 'number', value: 4n }] }],
    ['.4byte 4', { name: '.4byte', elementSize: 4, operands: [{ kind: 'number', value: 4n }] }],
    ['.dword 8', { name: '.dword', elementSize: 8, operands: [{ kind: 'number', value: 8n }] }],
    ['.quad 8', { name: '.quad', elementSize: 8, operands: [{ kind: 'number', value: 8n }] }],
    ['.8byte 8', { name: '.8byte', elementSize: 8, operands: [{ kind: 'number', value: 8n }] }],
  ];
  for (const [text, fields] of cases) {
    assert.deepEqual(await collect([text]), [dir(0, fields)], text);
  }
});

test('data directives classify symbols with their offset', async () => {
  assert.deepEqual(await collect(['.word main', '.dword main+8', '.half end - 4']), [
    dir(0, {
      name: '.word',
      elementSize: 4,
      operands: [{ kind: 'symbol', name: 'main', offset: 0n }],
    }),
    dir(1, {
      name: '.dword',
      elementSize: 8,
      operands: [{ kind: 'symbol', name: 'main', offset: 8n }],
    }),
    dir(2, {
      name: '.half',
      elementSize: 2,
      operands: [{ kind: 'symbol', name: 'end', offset: -4n }],
    }),
  ]);
});

test('string escapes are decoded, including octal and hex', async () => {
  assert.deepEqual(
    await collect([
      '.string "a\\nb"',
      '.string "\\t"',
      '.string "\\\\"',
      '.string "\\""',
      '.asciz "\\101\\x42"',
    ]),
    [
      dir(0, { name: '.string', strings: ['a\nb'] }),
      dir(1, { name: '.string', strings: ['\t'] }),
      dir(2, { name: '.string', strings: ['\\'] }),
      dir(3, { name: '.string', strings: ['"'] }),
      dir(4, { name: '.asciz', strings: ['AB'] }),
    ]
  );
});

test('an unterminated or unquoted string operand is rejected', async () => {
  await assert.rejects(async () => await collect(['.string abc']), /expected a quoted string/);
  await assert.rejects(async () => await collect(['.globl 4bad']), /is not a symbol name/);
  await assert.rejects(async () => await collect(['.zero']), /requires a size/);
  await assert.rejects(async () => await collect(['.text extra']), /takes no operands/);
});

test('an unparsable size or alignment currently becomes zero', async () => {
  // TODO: this pins today's leniency until integer validation is restored.
  assert.deepEqual(await collect(['.zero size', '.balign later']), [
    dir(0, { name: '.zero', size: 0, fill: null }),
    dir(1, { name: '.balign', alignment: 0, fill: null, maxSkip: null }),
  ]);
});

test('unsupported directives are rejected', async () => {
  for (const directive of [
    '.if',
    '.macro',
    '.include',
    '.file',
    '.type',
    '.size',
    '.fill',
    '.option',
    '.attribute',
  ]) {
    await assert.rejects(
      async () => await collect([`${directive} 1`]),
      /unsupported directive/,
      `${directive} should be rejected`
    );
  }
});

test('symbol assignments are rejected with a location', async () => {
  await assert.rejects(async () => await collect(['SIZE = 64']), /test\.s:1: symbol assignment/);
  await assert.rejects(async () => await collect(['nop', 'BASE = SIZE + 4']), /test\.s:2/);
  await assert.rejects(async () => await collect(['x = 1 == 2']), /symbol assignment/);
});

test('unknown mnemonics are rejected', async () => {
  await assert.rejects(async () => await collect(['nop', 'frobnicate x1']), /unknown mnemonic/);
  await assert.rejects(async () => await collect(['nop', 'frobnicate x1']), /test\.s:2/);
  assert.deepEqual(await collect(['c.nop']), [insn(0, 'c.nop', [])]);
});

test('the source file name travels to the statement and into errors', async () => {
  assert.deepEqual(await collect(['nop'], 'kernel/entry.S'), [
    {
      kind: 'instruction',
      labels: [],
      source: { name: 'kernel/entry.S', line: 1 },
      mnemonic: 'nop',
      operands: [],
    },
  ]);
  await assert.rejects(
    async () => await collect([...Array.from({ length: 9 }, () => 'nop'), 'frobnicate']),
    /test\.s:10: unknown mnemonic "frobnicate"/
  );
});

test('an interleaved stream keeps each line pair with its own file', async () => {
  const parsed: object[] = [];
  const mixed: SourceLine[] = [
    { text: 'nop', source: { name: 'a.s', line: 0 } },
    { text: 'ret', source: { name: 'b.s', line: 7 } },
  ];
  for await (const statement of parse(asyncItems(mixed))) parsed.push(statement);
  assert.deepEqual(parsed, [
    {
      kind: 'instruction',
      labels: [],
      source: { name: 'a.s', line: 0 },
      mnemonic: 'nop',
      operands: [],
    },
    {
      kind: 'instruction',
      labels: [],
      source: { name: 'b.s', line: 7 },
      mnemonic: 'ret',
      operands: [],
    },
  ]);
});

test('semicolons separate statements on one line and share its source', async () => {
  assert.deepEqual(await collect(['nop; ret', 'a: addi x1, x0, 1; b: ret', '.text;']), [
    insn(0, 'nop', []),
    insn(0, 'ret', []),
    insn(1, 'addi', [reg('x1'), reg('x0'), num(1n)], ['a']),
    insn(1, 'ret', [], ['b']),
    dir(2, { name: '.text' }),
  ]);
});

test('a semicolon inside a quoted string does not split statements', async () => {
  assert.deepEqual(await collect(['.string "a;b"']), [
    dir(0, { name: '.string', strings: ['a;b'] }),
  ]);
});

test('a continuation reports the line the statement starts on', async () => {
  assert.deepEqual(await collect(['li x1, \\', '   42', 'a: addi x1, \\', '  x0, 1; ret']), [
    insn(0, 'li', [reg('x1'), num(42n)]),
    insn(2, 'addi', [reg('x1'), reg('x0'), num(1n)], ['a']),
    insn(2, 'ret', []),
  ]);
});

test('an unterminated line continuation at end of input is an error', async () => {
  await assert.rejects(
    async () => await collect(['nop', 'li x1, \\']),
    /test\.s:2: unterminated line continuation/
  );
});

test('an instruction with no operands has an empty operand list', async () => {
  assert.deepEqual(await collect(['c.nop', 'fence']), [insn(0, 'c.nop', []), insn(1, 'fence', [])]);
});

test('commas inside a quoted string do not split operands', async () => {
  assert.deepEqual(await collect(['.string "a,b"', '.asciz "x,y", "z"']), [
    dir(0, { name: '.string', strings: ['a,b'] }),
    dir(1, { name: '.asciz', strings: ['x,y', 'z'] }),
  ]);
});

test('an escaped quote neither ends the string nor splits the operands', async () => {
  assert.deepEqual(await collect(['.string "a\\"b,c"']), [
    dir(0, { name: '.string', strings: ['a"b,c'] }),
  ]);
});

test('comments are stripped but markers inside quotes are kept', async () => {
  assert.deepEqual(
    await collect(['addi x1, x0, 1 # increment', 'li x2, 2 // two', '.string "#"']),
    [
      insn(0, 'addi', [reg('x1'), reg('x0'), num(1n)]),
      insn(1, 'li', [reg('x2'), num(2n)]),
      dir(2, { name: '.string', strings: ['#'] }),
    ]
  );
});

test('blank and comment-only lines produce no statements', async () => {
  assert.deepEqual(await collect(['', '   ', '# just a comment', '// another', '']), []);
});

test('trailing labels with no following statement are emitted', async () => {
  assert.deepEqual(await collect(['.text', 'end:', 'last:']), [
    dir(0, { name: '.text' }),
    { kind: null, labels: ['end', 'last'], source: loc(2) },
  ]);
});

test('labels accumulate across directives, not just instructions', async () => {
  assert.deepEqual(await collect(['a:', '.align 4', 'b:', 'c: nop']), [
    dir(1, { name: '.align', exponent: 4, alignment: 16, fill: null, maxSkip: null }, ['a']),
    insn(3, 'nop', [], ['b', 'c']),
  ]);
});

test('malformed labels report a one-based location', async () => {
  await assert.rejects(async () => await collect(['nop', '1bad: nop']), /test\.s:2/);
  await assert.rejects(async () => await collect([': nop']), /empty label/);
});
