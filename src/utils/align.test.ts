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

import { alignUp, alignUpBigInt } from '#utils/align';

test('alignUp handles zero, one, powers of two, and arbitrary alignments', () => {
  assert.equal(alignUp(7, 0), 7);
  assert.equal(alignUp(7, 1), 7);
  assert.equal(alignUp(7, 4), 8);
  assert.equal(alignUp(8, 4), 8);
  assert.equal(alignUp(7, 3), 9);
  assert.equal(alignUp(0x1_0000_0001, 4), 0x1_0000_0004);
});

test('alignUpBigInt handles full 64-bit values and arbitrary alignments', () => {
  assert.equal(alignUpBigInt(7n, 0n), 7n);
  assert.equal(alignUpBigInt(7n, 1n), 7n);
  assert.equal(alignUpBigInt(7n, 4n), 8n);
  assert.equal(alignUpBigInt(8n, 4n), 8n);
  assert.equal(alignUpBigInt(7n, 3n), 9n);
  assert.equal(alignUpBigInt(0x20_0000_0000_0001n, 4n), 0x20_0000_0000_0004n);
});
