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
 *
 * Note: These tests were ported from a previous symbol-table test suite.
 * The old buildSymbolTable returned a plain Map<string, number> directly; the
 * surviving API summarizeLayout returns an object with a .symbols
 * field.  Every old assertion has been preserved, adapted to the .symbols
 * accessor.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { INSTRUCTION_MAP } from '#assemble/instructions';
import { summarizeLayout } from '#assemble/layout';
import { sourceStatements } from '#testing/stream';

test('symbols use exact cumulative byte addresses across mixed lengths', async () => {
  const { symbols } = await summarizeLayout(
    sourceStatements([
      'start: addi x1, x0, 4',
      'compressed: c.addi x1, 1',
      'address: la x2, %pcrel_hi(data), %pcrel_lo(data)',
      'large: li x3, 0x123456789abcdef',
      'end: add x4, x5, x6',
    ])
  );

  assert.equal(symbols.get('start')?.address, 0);
  assert.equal(symbols.get('compressed')?.address, 4);
  assert.equal(symbols.get('address')?.address, 6);
  assert.equal(symbols.get('large')?.address, 14);
  assert.equal(symbols.get('end')?.address, 58);

  // Referenced but undefined names live in the same table, with no address.
  assert.equal(symbols.get('data')?.address, null);
  const defined = [...symbols]
    .filter(([, info]) => info.address !== null)
    .map(([name]) => name)
    .sort();
  assert.deepEqual(defined, ['address', 'compressed', 'end', 'large', 'start']);
});

test('label-only lines and multiple labels share the current address', async () => {
  const { symbols } = await summarizeLayout(
    sourceStatements(['outer: inner: addi x1, x0, 4', 'next:', 'third: nop', 'last:'])
  );

  assert.equal(symbols.get('outer')?.address, 0);
  assert.equal(symbols.get('inner')?.address, 0);
  assert.equal(symbols.get('next')?.address, 4);
  assert.equal(symbols.get('third')?.address, 4);
  assert.equal(symbols.get('last')?.address, 8);
});

test('comments and blank lines are handled', async () => {
  const { symbols } = await summarizeLayout(
    sourceStatements([
      '# leading comment',
      '// another comment',
      '',
      'start: addi x1, x0, 4 # trailing',
      '  // ignored',
      'end: li x2, 1 // trailing',
    ])
  );
  assert.equal(symbols.get('start')?.address, 0);
  assert.equal(symbols.get('end')?.address, 4);
});

test('startAddress is honored and must be a nonnegative safe integer', async () => {
  const lines = ['start: addi x1, x0, 4'];
  assert.equal(
    (await summarizeLayout(sourceStatements(lines, 16))).symbols.get('start')?.address,
    16
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(lines, -1)),
    /startAddress/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(lines, 1.5)),
    /startAddress/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(lines, Number.NaN)),
    /startAddress/
  );
});

test('li uses 4 or 44 bytes at all signed-12-bit boundaries', async () => {
  const { symbols } = await summarizeLayout(
    sourceStatements([
      'small: li x1, 2047',
      'low: li x2, -2048',
      'large: li x3, 2048',
      'negative: li x4, -2049',
      'end:',
    ])
  );

  assert.equal(symbols.get('small')?.address, 0);
  assert.equal(symbols.get('low')?.address, 4);
  assert.equal(symbols.get('large')?.address, 8);
  assert.equal(symbols.get('negative')?.address, 52);
  assert.equal(symbols.get('end')?.address, 96);
});

test('duplicate and malformed labels fail with line numbers', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['one: nop', 'one: nop'])),
    /duplicate label "one"/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['same: same: nop'])),
    /duplicate label "same"/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['bad-label: nop'])),
    /malformed label/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements([': nop'])),
    /malformed label/
  );
});

test('unknown mnemonics and directives fail with line numbers', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['start: nop', 'bogus x1'])),
    /unknown mnemonic "bogus"/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['.unknown_directive'])),
    /unsupported directive "\.unknown_directive"/
  );
});

test('.text is accepted as a no-op directive', async () => {
  const { symbols } = await summarizeLayout(sourceStatements(['.text', 'start: nop', '.text']));
  assert.strictEqual(symbols.get('start')?.address, 0);
});

test('.globl marks a label as global', async () => {
  const { globalLabels } = await summarizeLayout(
    sourceStatements(['foo: addi x1, x0, 1', '.globl foo', 'bar: nop', '.globl bar'])
  );
  assert.ok(globalLabels.has('foo'));
  assert.ok(globalLabels.has('bar'));
});

test('.global is an alias for .globl', async () => {
  const { globalLabels } = await summarizeLayout(sourceStatements(['baz: nop', '.global baz']));
  assert.ok(globalLabels.has('baz'));
});

test('.globl with undefined label produces an undefined global', async () => {
  const { globalLabels, symbols } = await summarizeLayout(
    sourceStatements(['.globl undef_lbl', 'start: nop'])
  );
  assert.ok(globalLabels.has('undef_lbl'));
  assert.ok(!symbols.has('undef_lbl'));
});

test('li requires a numeric constant for variable-length layout', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['bad: li x1, target'])),
    /numeric constant.*target/
  );
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['bad: li x1'])),
    /Wrong number of operands for "li" at line 1/
  );
});

test('fixed-length pseudos ignore relocation-like operand text', async () => {
  const { symbols } = await summarizeLayout(
    sourceStatements([
      'address: la x1, %pcrel_hi(target), %pcrel_lo(target)',
      'call: call x2, %pcrel_hi(target), %pcrel_lo(target)',
      'end: nop',
    ])
  );

  assert.equal(symbols.get('address')?.address, 0);
  assert.equal(symbols.get('call')?.address, 8);
  assert.equal(symbols.get('end')?.address, 16);
});

test('literal forms include signs, prefixes, and underscore separators', async () => {
  const { symbols } = await summarizeLayout(
    sourceStatements([
      'hex: li x1, 0x7ff',
      'binary: li x2, 0b1000_0000_0000',
      'octal: li x3, -0o10',
      'plus: li x4, +2047',
      'plusHex: li x5, +0X800',
      'negativeHex: li x6, -0x800',
      'negativeZero: li x7, -0',
      'end:',
    ])
  );

  assert.equal(symbols.get('hex')?.address, 0);
  assert.equal(symbols.get('binary')?.address, 4);
  assert.equal(symbols.get('octal')?.address, 48);
  assert.equal(symbols.get('plus')?.address, 52);
  assert.equal(symbols.get('plusHex')?.address, 56);
  assert.equal(symbols.get('negativeHex')?.address, 100);
  assert.equal(symbols.get('negativeZero')?.address, 104);
  assert.equal(symbols.get('end')?.address, 108);
});

test('address overflow is rejected at the safe-integer boundary', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['nop'], Number.MAX_SAFE_INTEGER)),
    /Address overflow/
  );
});

test("symbol layout advances by the instruction map's reported length", async () => {
  const reported = INSTRUCTION_MAP.get('addi')?.instructionSize;
  assert.equal(typeof reported, 'number');
  const lines = ['start:', 'addi x1, x0, 4', 'end:'];
  assert.equal(
    (await summarizeLayout(sourceStatements(lines))).symbols.get('end')?.address,
    reported
  );
});

test('.align directive with exponent zero is no-op', async () => {
  const { sections } = await summarizeLayout(sourceStatements(['nop', '.align 0', 'nop']));
  assert.strictEqual(sections.get('.text')?.size, 8);
});

test('.bss rejects .word directive with line number', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['.bss', 'val: .word 7', '.text'])),
    /"\.word" is not allowed in \.bss/
  );
});

test('.bss rejects .byte directive with line number', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['.bss', '.byte 1'])),
    /"\.byte" is not allowed in \.bss/
  );
});

test('.bss rejects instruction with line number', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['.bss', 'nop'])),
    /instructions are not allowed in \.bss/
  );
});

test('defsym definitions become absolute global symbols', async () => {
  /** Expected shape for a --defsym definition. */
  const abs = (address: number) => ({ address, section: null, global: true });
  const symbolsOf = async (defsym: readonly string[]): Promise<ReadonlyMap<string, unknown>> =>
    (await summarizeLayout(sourceStatements([]), defsym)).symbols;

  assert.deepEqual(await symbolsOf([]), new Map());
  assert.deepEqual(await symbolsOf(['value=42']), new Map([['value', abs(42)]]));
  assert.deepEqual(await symbolsOf(['value=0b10_1010']), new Map([['value', abs(42)]]));
  assert.deepEqual(await symbolsOf(['value=0x10']), new Map([['value', abs(16)]]));
  assert.deepEqual(
    await symbolsOf(['a=1', 'b=2']),
    new Map([
      ['a', abs(1)],
      ['b', abs(2)],
    ])
  );
});

test('defsym accepts every symbol spelling the assembler allows', async () => {
  const { symbols } = await summarizeLayout(sourceStatements([]), [
    'value=42',
    '_private=0x10',
    '.local=0b1010',
    '$dollar=7',
  ]);
  assert.equal(symbols.get('value')?.address, 42);
  assert.equal(symbols.get('_private')?.address, 16);
  assert.equal(symbols.get('.local')?.address, 10);
  assert.equal(symbols.get('$dollar')?.address, 7);
});

test('defsym rejects malformed definitions', async () => {
  /** Attempt a set of definitions against empty source. */
  const attempt = async (defsym: readonly string[]): Promise<unknown> =>
    await summarizeLayout(sourceStatements([]), defsym);

  await assert.rejects(
    async () => await attempt(['value']),
    /--defsym expects symbol=value, got "value"/
  );
  await assert.rejects(async () => await attempt(['=42']), /--defsym expects symbol=value/);
  await assert.rejects(async () => await attempt(['1value=42']), /--defsym expects symbol=value/);
  await assert.rejects(
    async () => await attempt(['value=abc']),
    /--defsym value for "value" must be an integer/
  );
  await assert.rejects(
    async () => await attempt(['value=']),
    /--defsym value for "value" must be an integer/
  );
  await assert.rejects(
    async () => await attempt(['value=-1']),
    /must be a nonnegative safe integer/
  );
  await assert.rejects(
    async () => await attempt(['value=9007199254740992']),
    /must be a nonnegative safe integer/
  );
});

test('defsym may define a name the source only references', async () => {
  const { symbols } = await summarizeLayout(sourceStatements(['j elsewhere']), ['elsewhere=8']);
  assert.equal(symbols.get('elsewhere')?.address, 8);
  assert.equal(symbols.get('elsewhere')?.section, null);
});

test('defsym that shadows a source label is rejected', async () => {
  await assert.rejects(
    async () => await summarizeLayout(sourceStatements(['start: nop']), ['start=1']),
    /--defsym "start" conflicts with a source label/
  );
});
