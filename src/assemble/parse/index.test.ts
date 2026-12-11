/*
 * Copyright 2026 Raymond Lam
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// oxlint-disable no-unsafe-member-access -- Helpers return `any` so tests can freely assert on variant-specific fields without intersection-narrowing issues.
// oxlint-disable no-unsafe-assignment, no-explicit-any, no-unsafe-call -- Helpers intentionally return any; casts are safe by construction.

// Streaming parser tests.  These assert the current contract directly: source
// operands retain their spelling, statements carry their placement, and symbol
// operands produce references and relocations.

import assert from 'node:assert/strict';
import test from 'node:test';

import { parse } from '#assemble/parse';
import type { Statement } from '#assemble/parse';
import type { SourceLine } from '#assemble/source';
import { asyncItems } from '#testing/stream';

const NAME = 'test.s';

/** Consume an asynchronous statement stream in source order. */
const collectStatements = async (stream: AsyncIterable<Statement>): Promise<Statement[]> => {
  const statements: Statement[] = [];
  for await (const statement of stream) statements.push(statement);
  return statements;
};

/** Parse lines from one named source file. */
const collect = (texts: readonly string[], name = NAME): Promise<Statement[]> => {
  const lines: readonly SourceLine[] = texts.map((text, index) => ({
    text,
    source: { name, line: index + 1 },
  }));
  return collectStatements(parse(asyncItems(lines)));
};

/** Return one statement after proving it carries instruction data. Uses a local cast to bypass intersection-narrowing limits. */
const instructionAt = (statements: readonly Statement[], index: number): any => {
  const raw = statements[index];
  assert(typeof raw !== 'undefined');
  // Runtime check confirms this is not a directive or labels-statement.
  const r = raw as Record<string, unknown>;
  assert(typeof r.mnemonic === 'string', 'expected instruction at index ' + index);
  return raw;
};

/** Return one statement after proving it carries directive data. Uses a local cast to bypass intersection-narrowing limits. */
const directiveAt = (statements: readonly Statement[], index: number): any => {
  const raw = statements[index];
  assert(typeof raw !== 'undefined');
  // Runtime check confirms this is not an instruction or labels-statement.
  const r = raw as Record<string, unknown>;
  assert(typeof r.name === 'string', 'expected directive at index ' + index);
  return raw;
};

test('stacked labels attach to the next instruction and addresses advance by size', async () => {
  const statements = await collect(['foo:', 'bar:', 'baz: ld x5, 16(x2)', 'addi x5, x5, 1']);

  assert.equal(statements.length, 2);
  const load = instructionAt(statements, 0);
  assert.deepEqual(load.labels, ['foo', 'bar', 'baz']);
  assert.equal(load.mnemonic, 'ld');
  assert.deepEqual(load.operands, [
    { text: 'x5', type: 'register', name: 'x5' },
    {
      text: '16(x2)',
      type: 'address',
      operator: null,
      label: null,
      offset: 16n,
      base: { type: 'register', name: 'x2' },
    },
  ]);
  assert.equal(load.section, '.text');
  assert.equal(load.address, 0);
  assert.equal(load.size, 4);

  const add = instructionAt(statements, 1);
  assert.deepEqual(add.labels, []);
  assert.equal(add.address, 4);
  assert.equal(add.size, 4);
});

test('directives retain their labels, payloads, and placement', async () => {
  const statements = await collect(['.text', 'start: .word 1, 2']);

  const text = directiveAt(statements, 0);
  assert.equal(text.name, '.text');
  assert.equal(text.size, 0);

  const word = directiveAt(statements, 1);
  assert.deepEqual(word.labels, ['start']);
  assert.equal(word.name, '.word');
  assert.equal(word.elementSize, 4);
  assert.deepEqual(word.operands, [
    { kind: 'number', value: 1n },
    { kind: 'number', value: 2n },
  ]);
  assert.equal(word.address, 0);
  assert.equal(word.size, 8);
});

test('mnemonics and directive names fold case while operands retain spelling', async () => {
  const statements = await collect(['Main: LI x1, 1', 'Loop: .TEXT', 'Mv X5, Symbol']);

  const li = instructionAt(statements, 0);
  assert.deepEqual(li.labels, ['Main']);
  assert.equal(li.mnemonic, 'li');
  assert.deepEqual(li.operands, [
    { text: 'x1', type: 'register', name: 'x1' },
    { text: '1', type: 'number', value: 1n },
  ]);
  assert.equal(li.size, 4);

  const text = directiveAt(statements, 1);
  assert.deepEqual(text.labels, ['Loop']);
  assert.equal(text.name, '.text');

  const move = instructionAt(statements, 2);
  assert.equal(move.mnemonic, 'mv');
  assert.deepEqual(move.operands[0], { text: 'X5', type: 'register', name: 'X5' });
  assert.deepEqual(move.operands[1], {
    text: 'Symbol',
    type: 'address',
    operator: null,
    label: 'Symbol',
    offset: 0n,
    base: null,
  });
});

test('numeric local labels remain symbolic operands', async () => {
  const statements = await collect(['1: addi x1, x1, -1', '2:', 'bnez x1, 1b', 'j 2f']);

  assert.deepEqual(instructionAt(statements, 0).labels, ['1']);
  assert.deepEqual(instructionAt(statements, 1).labels, ['2']);
  assert.deepEqual(instructionAt(statements, 1).operands[1], {
    text: '1b',
    type: 'address',
    operator: null,
    label: '1b',
    offset: 0n,
    base: null,
  });
  assert.deepEqual(instructionAt(statements, 2).operands[0], {
    text: '2f',
    type: 'address',
    operator: null,
    label: '2f',
    offset: 0n,
    base: null,
  });
});

test('address parsing separates operators, symbols, offsets, and base registers', async () => {
  const statements = await collect([
    'lw x1, foo(x2)',
    'lw x1, -4(sp)',
    'sw x1, foo+16(x2)',
    'lw x1, %lo(bar)(x3)',
    'sw x1, %pcrel_lo(.L1)(x4)',
  ]);

  assert.deepEqual(instructionAt(statements, 0).operands[1], {
    text: 'foo(x2)',
    type: 'address',
    operator: null,
    label: 'foo',
    offset: 0n,
    base: { type: 'register', name: 'x2' },
  });
  assert.deepEqual(instructionAt(statements, 1).operands[1], {
    text: '-4(sp)',
    type: 'address',
    operator: null,
    label: null,
    offset: -4n,
    base: { type: 'register', name: 'sp' },
  });
  assert.deepEqual(instructionAt(statements, 2).operands[1], {
    text: 'foo+16(x2)',
    type: 'address',
    operator: null,
    label: 'foo',
    offset: 16n,
    base: { type: 'register', name: 'x2' },
  });
  assert.deepEqual(instructionAt(statements, 3).operands[1], {
    text: '%lo(bar)(x3)',
    type: 'address',
    operator: 'lo',
    label: 'bar',
    offset: 0n,
    base: { type: 'register', name: 'x3' },
  });
  assert.deepEqual(instructionAt(statements, 4).operands[1], {
    text: '%pcrel_lo(.L1)(x4)',
    type: 'address',
    operator: 'pcrel_lo',
    label: '.L1',
    offset: 0n,
    base: { type: 'register', name: 'x4' },
  });
});

test('invalid address expressions and bases identify their source line', async () => {
  await assert.rejects(collect(['lw x1, 0(notreg)']), /test\.s:1: base "notreg" is not a register/);
  await assert.rejects(
    collect(['lw x1, foo+bar(x2)']),
    /test\.s:1: unsupported address expression/
  );
});

test('directive families produce structured payloads', async () => {
  const statements = await collect([
    '.section foo,"aw",@progbits',
    '.align 4',
    '.balign 8, 0xff, 4',
    '.globl foo, bar',
    '.string "hello"',
    '.asciz "world"',
    '.zero 16',
    '.space 32, 0xaa',
  ]);

  assert.deepEqual(directiveAt(statements, 0), {
    name: '.section',
    section: 'foo',
    flags: 'aw',
    sectionType: 'progbits',
    labels: [],
    source: { name: NAME, line: 1 },
    address: 0,
    size: 0,
    relocations: [],
    compressed: false,
    alignment: 0,
  });
  assert.deepEqual(directiveAt(statements, 1), {
    name: '.align',
    exponent: 4,
    alignment: 16,
    fill: null,
    maxSkip: null,
    labels: [],
    source: { name: NAME, line: 2 },
    section: 'foo',
    address: 0,
    size: 0,
    relocations: [],
    compressed: false,
  });
  assert.equal(directiveAt(statements, 2).name, '.balign');
  const globals = directiveAt(statements, 3);
  assert(globals.name === '.globl');
  assert.deepEqual(globals.symbols, ['foo', 'bar']);
  const string = directiveAt(statements, 4);
  assert(string.name === '.string');
  assert.deepEqual(string.strings, ['hello']);
  const asciz = directiveAt(statements, 5);
  assert(asciz.name === '.asciz');
  assert.deepEqual(asciz.strings, ['world']);
  assert.equal(directiveAt(statements, 6).size, 16);
  assert.equal(directiveAt(statements, 7).size, 32);
});

test('data symbols carry offsets and absolute relocations', async () => {
  const statements = await collect(['.data', 'values: .word foo, bar+4, 42']);
  const word = directiveAt(statements, 1);
  assert(word.name === '.word');

  assert.deepEqual(word.operands, [
    { kind: 'symbol', name: 'foo', offset: 0n },
    { kind: 'symbol', name: 'bar', offset: 4n },
    { kind: 'number', value: 42n },
  ]);
  assert.deepEqual(word.relocations, [
    { offset: 0, section: '.data', type: 1, symbolName: 'foo', addend: 0 },
    { offset: 4, section: '.data', type: 1, symbolName: 'bar', addend: 4 },
  ]);
  assert.equal(word.size, 12);
});

test('string directives decode escapes and reject unquoted operands', async () => {
  const statements = await collect(['.string "a,b;#\\n\\t\\\\\\x41"']);
  const string = directiveAt(statements, 0);
  assert(string.name === '.string');
  assert.deepEqual(string.strings, ['a,b;#\n\t\\A']);
  await assert.rejects(collect(['.string hello']), /expected a quoted string/);
});

test('unsupported syntax fails rather than being forwarded', async () => {
  await assert.rejects(collect(['.if x > 0']), /unsupported directive "\.if"/);
  await assert.rejects(collect(['SIZE = 64']), /symbol assignment is not supported/);
  await assert.rejects(collect(['frobnicate x1']), /unknown mnemonic "frobnicate"/);
});

test('the source file name reaches statements and diagnostics', async () => {
  const statements = await collect(['foo: addi x1, x0, 1'], 'bad.s');
  assert.deepEqual(instructionAt(statements, 0).source, { name: 'bad.s', line: 1 });
  await assert.rejects(
    collect(['frobnicate x1'], 'bad.s'),
    /bad\.s:1: unknown mnemonic "frobnicate"/
  );
});

test('interleaved source streams preserve each line origin', async () => {
  const lines: readonly SourceLine[] = [
    { text: 'nop', source: { name: 'a.s', line: 9 } },
    { text: 'ret', source: { name: 'b.s', line: 7 } },
  ];
  const statements = await collectStatements(parse(asyncItems(lines)));
  assert.deepEqual(instructionAt(statements, 0).source, { name: 'a.s', line: 9 });
  assert.deepEqual(instructionAt(statements, 1).source, { name: 'b.s', line: 7 });
});

test('semicolons split statements without splitting quoted strings', async () => {
  const statements = await collect(['foo: addi x1, x2, 3; addi x2, x1, 4', '.string "a;b"']);
  assert.equal(statements.length, 3);
  assert.equal(instructionAt(statements, 0).mnemonic, 'addi');
  assert.deepEqual(instructionAt(statements, 0).labels, ['foo']);
  assert.deepEqual(instructionAt(statements, 1).source, { name: NAME, line: 1 });
  const string = directiveAt(statements, 2);
  assert(string.name === '.string');
  assert.deepEqual(string.strings, ['a;b']);
});

test('continuations join source text and report the starting line', async () => {
  const statements = await collect(['addi x1, \\', 'x2, 3']);
  assert.equal(instructionAt(statements, 0).mnemonic, 'addi');
  assert.deepEqual(instructionAt(statements, 0).source, { name: NAME, line: 1 });
  await assert.rejects(collect(['addi x1, \\']), /unterminated line continuation/);
});

test('blank lines and comments produce no statements, including quoted markers', async () => {
  const statements = await collect(['', '  ', '# comment', '.string "a#b"']);
  assert.equal(statements.length, 1);
  const string = directiveAt(statements, 0);
  assert(string.name === '.string');
  assert.deepEqual(string.strings, ['a#b']);
  assert.deepEqual(directiveAt(statements, 0).source, { name: NAME, line: 4 });
});

test('trailing labels produce a zero-sized labels statement', async () => {
  const statements = await collect(['start:', 'nop', 'last:']);
  assert.equal(statements.length, 2);
  const trailing = statements[1]!;
  // LabelsStatement has no payload beyond labels; check via absence of other variants.
  const r = trailing as Record<string, unknown>;
  const isLabels = !('mnemonic' in r) && !('name' in r);
  assert(isLabels);
  assert.deepEqual(trailing.labels, ['last']);
  assert.equal(trailing.address, 4);
  assert.equal(trailing.size, 0);
});

test('duplicate and malformed labels report one-based locations', async () => {
  await assert.rejects(collect(['same: nop', 'same: nop']), /test\.s:2: duplicate label "same"/);
  await assert.rejects(collect([': invalid']), /test\.s:1: malformed label/);
});

test('compressed instructions and alignment padding affect placement', async () => {
  const statements = await collect(['c.nop', '.align 2', 'nop']);
  assert.equal(instructionAt(statements, 0).size, 2);
  assert.equal(instructionAt(statements, 0).compressed, true);
  assert.equal(directiveAt(statements, 1).size, 2);
  assert.equal(directiveAt(statements, 1).compressed, true);
  assert.equal(instructionAt(statements, 2).address, 4);
});

test('symbol references are collected and encoder operands receive zero placeholders', async () => {
  const statements = await collect(['lw x1, foo(x2)', 'lui x3, %hi(bar)', 'addi x3, x3, %lo(bar)']);
  const load = instructionAt(statements, 0);
  assert.deepEqual(load.references, ['foo']);
  assert.deepEqual(load.modifiedOperands, ['x1', '0(x2)']);
  assert.deepEqual(load.relocations, [
    { offset: 0, section: '.text', type: 27, symbolName: 'foo', addend: 0 },
  ]);
  assert.deepEqual(instructionAt(statements, 1).modifiedOperands, ['x3', '0']);
  assert.deepEqual(instructionAt(statements, 2).modifiedOperands, ['x3', 'x3', '0']);
});

test('operator relocations follow the field family they are written in', async () => {
  const statements = await collect([
    'lui x1, %hi(x)',
    'auipc x1, %pcrel_hi(x)',
    'lw x1, %lo(x)(x2)',
    'sw x1, %lo(x)(x2)',
    'lw x1, %pcrel_lo(x)(x2)',
    'sw x1, %pcrel_lo(x)(x2)',
  ]);
  // %hi/%pcrel_hi are U-type only; %lo/%pcrel_lo pick _I or _S from the field.
  const expected = [26, 23, 27, 28, 24, 25];
  expected.forEach((type, index) => {
    const relocations: readonly Readonly<{ type: number }>[] = instructionAt(
      statements,
      index
    ).relocations;
    assert.equal(relocations.length, 1);
    assert.equal(relocations[0]?.type, type);
  });
});

test('relocation operators are rejected in formats that cannot carry them', async () => {
  const cases: readonly [string, RegExp][] = [
    ['addi x1, x0, %hi(x)', /%hi operator used in non-U-type instruction "addi" at line 1/],
    ['lw x1, %hi(x)(x2)', /%hi operator used in non-U-type instruction "lw" at line 1/],
    ['jal x1, %lo(x)', /%lo operator used in non-I\/S-type instruction "jal" at line 1/],
    ['beq x1, x2, %pcrel_hi(x)', /non-U-type instruction "beq"/],
    ['lui x1, %lo(x)', /%lo operator used in non-I\/S-type instruction "lui" at line 1/],
    ['c.li a0, %lo(x)', /%lo operator used in non-I\/S-type instruction "c\.li" at line 1/],
  ];
  for (const [source, expected] of cases) await assert.rejects(collect([source]), expected);
});

test('a bare operator operand is not split as offset(base)', async () => {
  // `%lo(x)` ends in `)`, but the parenthesized part names a symbol, not a base.
  await assert.rejects(collect(['jal x1, %lo(x)']), /%lo operator used in non-I\/S-type/);
  const statements = await collect(['jal x1, target']);
  assert.deepEqual(instructionAt(statements, 0).relocations, [
    { offset: 0, section: '.text', type: 17, symbolName: 'target', addend: 0 },
  ]);
});

test('li sizes 64-bit immediates consistently with its encoder', async () => {
  const statements = await collect(['li x1, 0xffffffffffffffff', 'li x1, 0x7fffffffffffffff']);
  // 0xffffffffffffffff normalizes to -1, so it is the 4-byte addi form.
  assert.equal(instructionAt(statements, 0).size, 4);
  assert.equal(instructionAt(statements, 1).size, 44);

  await assert.rejects(
    collect(['li x1, 0x10000000000000000']),
    /li immediate 0x10000000000000000 at line 1 is outside the 64-bit range/
  );
  await assert.rejects(
    collect(['li x1, -0x8000000000000001']),
    /li immediate -0x8000000000000001 at line 1 is outside the 64-bit range/
  );
});

test('PC-relative pseudo-instructions define their synthetic relocation label', async () => {
  const statements = await collect(['la a0, target']);
  const la = instructionAt(statements, 0);
  assert.deepEqual(la.labels, ['.Lpcrel0']);
  assert.deepEqual(
    la.relocations.map((r: { type: number; symbolName: string }) => ({
      type: r.type,
      symbolName: r.symbolName,
    })),
    [
      { type: 23, symbolName: 'target' },
      { type: 24, symbolName: '.Lpcrel0' },
    ]
  );
});

test('empty operand lists and empty address offsets are represented explicitly', async () => {
  const statements = await collect([
    'c.nop',
    'fence',
    'jalr x1, 0(a1)',
    'ld x2, (a2)',
    'lui x3, %hi(foo)',
  ]);
  assert.deepEqual(instructionAt(statements, 0).operands, []);
  assert.deepEqual(instructionAt(statements, 1).operands, []);
  assert.deepEqual(instructionAt(statements, 2).operands[1], {
    text: '0(a1)',
    type: 'address',
    operator: null,
    label: null,
    offset: 0n,
    base: { type: 'register', name: 'a1' },
  });
  assert.deepEqual(instructionAt(statements, 3).operands[1], {
    text: '(a2)',
    type: 'address',
    operator: null,
    label: null,
    offset: 0n,
    base: { type: 'register', name: 'a2' },
  });
  assert.deepEqual(instructionAt(statements, 4).operands[1], {
    text: '%hi(foo)',
    type: 'address',
    operator: 'hi',
    label: 'foo',
    offset: 0n,
    base: null,
  });
});

test('quoted commas and escaped quotes remain inside string operands', async () => {
  const statements = await collect(['.string "a,b"', '.asciz "x,y", "z"', '.string "a\\"b,c"']);
  const string = directiveAt(statements, 0);
  assert(string.name === '.string');
  assert.deepEqual(string.strings, ['a,b']);
  const asciz = directiveAt(statements, 1);
  assert(asciz.name === '.asciz');
  assert.deepEqual(asciz.strings, ['x,y', 'z']);
  const escaped = directiveAt(statements, 2);
  assert(escaped.name === '.string');
  assert.deepEqual(escaped.strings, ['a"b,c']);
});

test('extension gating reports a missing requirement before operand arity or syntax', async () => {
  const lines: readonly SourceLine[] = [
    { text: 'fadd.d f1, f2, f3', source: { name: NAME, line: 1 } },
  ];
  const statements = parse(asyncItems(lines), 0, new Set(['i', 'm']));
  await assert.rejects(collectStatements(statements), /requires extension "d"/);

  const malformed: readonly SourceLine[] = [
    { text: 'c.li a0, not*valid', source: { name: NAME, line: 1 } },
  ];
  const restricted = parse(asyncItems(malformed), 0, new Set(['i']));
  await assert.rejects(collectStatements(restricted), /requires extension "c"/);
});

test('wrong operand counts, .bss instructions, and duplicate labels are rejected', async () => {
  await assert.rejects(collect(['addi x1']), /Wrong number of operands/);
  await assert.rejects(collect(['.bss', 'nop']), /instructions are not allowed in \.bss/);
  await assert.rejects(collect(['same: same: nop']), /duplicate label "same"/);
});

test('operators over constants are validated but stay constant expressions', async () => {
  await assert.rejects(collect(['jal x1, %lo(1)']), /%lo operator used in non-I\/S-type/);
  await assert.rejects(collect(['addi x1, x0, %hi(1)']), /%hi operator used in non-U-type/);
  await assert.rejects(collect(['lui x1, %lo(1)']), /%lo operator used in non-I\/S-type/);
  // A PC-relative operator has no constant value, so folding it would be wrong.
  await assert.rejects(
    collect(['auipc x1, %pcrel_hi(0x10)']),
    /%pcrel_hi operator requires a symbol, got "0x10"/
  );
  await assert.rejects(
    collect(['lw x2, %pcrel_lo(4)(x3)']),
    /%pcrel_lo operator requires a symbol, got "4"/
  );

  const statements = await collect(['lui x1, %hi(0x1234)', 'lw x2, %lo(4)(x3)']);
  const lui = instructionAt(statements, 0);
  assert.deepEqual(lui.relocations, []);
  assert.deepEqual(lui.modifiedOperands, ['x1', '%hi(0x1234)']);
  const load = instructionAt(statements, 1);
  assert.deepEqual(load.relocations, []);
  assert.deepEqual(load.modifiedOperands, ['x2', '%lo(4)(x3)']);
});

test('a numeric operand inside an operator is a constant, not a digit-only label', async () => {
  // `1:` is a valid label in this dialect, but operator classification is
  // lexical: an integer literal is a constant even when a digit-only label of
  // that name exists.
  await assert.rejects(
    collect(['1:', 'auipc x1, %pcrel_hi(1)']),
    /%pcrel_hi operator requires a symbol, got "1"/
  );
  const statements = await collect(['1:', 'lui x1, %hi(1)']);
  assert.deepEqual(instructionAt(statements, 0).labels, ['1']);
  assert.deepEqual(instructionAt(statements, 0).relocations, []);
});
