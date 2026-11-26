import assert from 'node:assert/strict';
import test from 'node:test';
import { parseIntegerLiteral, parseSymbolDefinition } from '#parse';

test('parseIntegerLiteral', () => {
  assert.strictEqual(parseIntegerLiteral('42'), 42n);
  assert.strictEqual(parseIntegerLiteral('0xFF'), 255n);
  assert.strictEqual(parseIntegerLiteral('0b1010'), 10n);
  assert.strictEqual(parseIntegerLiteral('0o77'), 63n);
  assert.strictEqual(parseIntegerLiteral('+42'), 42n);
  assert.strictEqual(parseIntegerLiteral('-42'), -42n);
  assert.strictEqual(parseIntegerLiteral('0x_'), null);
  assert.strictEqual(parseIntegerLiteral('0b_'), null);
  assert.strictEqual(parseIntegerLiteral('0o_'), null);
  assert.strictEqual(parseIntegerLiteral('abc'), null);
  assert.strictEqual(parseIntegerLiteral(''), null);
});

test('parseSymbolDefinition', () => {
  assert.deepEqual(parseSymbolDefinition('value=42'), { symbol: 'value', valueText: '42' });
  assert.deepEqual(parseSymbolDefinition('_private=0x10'), {
    symbol: '_private',
    valueText: '0x10',
  });
  assert.deepEqual(parseSymbolDefinition('.local=0b1010'), {
    symbol: '.local',
    valueText: '0b1010',
  });
  assert.deepEqual(parseSymbolDefinition('$dollar=7'), { symbol: '$dollar', valueText: '7' });
  assert.deepEqual(parseSymbolDefinition('value=-1'), { symbol: 'value', valueText: '-1' });
  assert.deepEqual(parseSymbolDefinition('value=0b10_1010'), {
    symbol: 'value',
    valueText: '0b10_1010',
  });
  // Empty value text is still a definition; the caller rejects it as a non-integer.
  assert.deepEqual(parseSymbolDefinition('value='), { symbol: 'value', valueText: '' });
  assert.equal(parseSymbolDefinition('value'), null);
  assert.equal(parseSymbolDefinition('=42'), null);
  assert.equal(parseSymbolDefinition('1value=42'), null);
  assert.equal(parseSymbolDefinition('value=42=43') !== null, true);
  assert.equal(parseSymbolDefinition(''), null);
});
