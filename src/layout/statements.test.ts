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

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseStatement } from '#layout/statements';

/** Parse one line and return only its instruction statement. */
const instruction = (raw: string) => {
  const { statement } = parseStatement(raw, 1);
  assert.equal(statement?.kind, 'instruction');
  return statement;
};

test('instructions keep their source spelling and lowercase mnemonic', () => {
  assert.deepEqual(instruction('addi x1, x0, 42'), {
    kind: 'instruction',
    written: 'addi',
    mnemonic: 'addi',
    operands: ['x1', 'x0', '42'],
  });
  assert.deepEqual(instruction('nop'), {
    kind: 'instruction',
    written: 'nop',
    mnemonic: 'nop',
    operands: [],
  });
  assert.deepEqual(instruction('ADDI x1, x0, 1'), {
    kind: 'instruction',
    written: 'ADDI',
    mnemonic: 'addi',
    operands: ['x1', 'x0', '1'],
  });
});

test('leading labels are separated from the statement', () => {
  assert.deepEqual(parseStatement('label: addi x1, x0, 1', 1), {
    labels: ['label'],
    statement: {
      kind: 'instruction',
      written: 'addi',
      mnemonic: 'addi',
      operands: ['x1', 'x0', '1'],
    },
  });
  assert.deepEqual(parseStatement('label1: label2: addi x1, x0, 1', 1).labels, [
    'label1',
    'label2',
  ]);
  assert.deepEqual(parseStatement('label  : addi x1, x0, 1', 1).labels, ['label']);
  assert.deepEqual(parseStatement('outer: inner: nop', 1).labels, ['outer', 'inner']);
  assert.deepEqual(parseStatement('label:', 1), { labels: ['label'], statement: null });
});

test('comments terminate the line', () => {
  assert.deepEqual(instruction('addi x1, x0, 42  # comment').operands, ['x1', 'x0', '42']);
  assert.deepEqual(instruction('addi x1, x0, 1  // comment').operands, ['x1', 'x0', '1']);
  assert.deepEqual(parseStatement('  # comment', 1), { labels: [], statement: null });
  assert.deepEqual(parseStatement('  // comment', 1), { labels: [], statement: null });
});

test('blank lines have no statement', () => {
  assert.deepEqual(parseStatement('', 1), { labels: [], statement: null });
  assert.deepEqual(parseStatement('   ', 1), { labels: [], statement: null });
});

test('directives keep their raw text for pass 2', () => {
  assert.deepEqual(parseStatement('.word 1, 2', 1).statement, {
    kind: 'directive',
    name: '.word',
    rest: '.word 1, 2',
  });
  assert.deepEqual(parseStatement('data: .string "a,b"', 1), {
    labels: ['data'],
    statement: { kind: 'directive', name: '.string', rest: '.string "a,b"' },
  });
});

test('malformed labels are rejected with a line number', () => {
  assert.throws(() => parseStatement(': nop', 7), /Malformed label at line 7: empty label/);
  assert.throws(
    () => parseStatement('bad-label: nop', 3),
    /Malformed label at line 3: "bad-label"/
  );
});
