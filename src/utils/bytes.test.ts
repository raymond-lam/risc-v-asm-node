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

import {
  bytes16,
  bytes32,
  bytes64BigInt,
  readInt64,
  readUint16,
  readUint32,
  readUint64,
  writeInteger,
} from '#utils/bytes';

test('bytes32 serializes 32-bit values little-endian', () => {
  assert.deepEqual(bytes32(0x1234_5678), Uint8Array.from([0x78, 0x56, 0x34, 0x12]));
  assert.deepEqual(bytes32(0xffff_ffff), Uint8Array.from([0xff, 0xff, 0xff, 0xff]));
});

test('bytes32 uses only the low 32 bits', () => {
  assert.deepEqual(bytes32(0x1_2345_6789), Uint8Array.from([0x89, 0x67, 0x45, 0x23]));
});

test('bytes16 serializes 16-bit values little-endian', () => {
  assert.deepEqual(bytes16(0xabcd), Uint8Array.from([0xcd, 0xab]));
  assert.deepEqual(bytes16(0xffff), Uint8Array.from([0xff, 0xff]));
});

test('bytes16 uses only the low 16 bits', () => {
  assert.deepEqual(bytes16(0x1234_abcd), Uint8Array.from([0xcd, 0xab]));
});

test('bytes64BigInt serializes full 64-bit values', () => {
  assert.deepEqual(
    bytes64BigInt(0x0102_0304_0506_0708n),
    Uint8Array.from([0x08, 0x07, 0x06, 0x05, 0x04, 0x03, 0x02, 0x01])
  );
  assert.deepEqual(bytes64BigInt(-1n), new Uint8Array(8).fill(0xff));
});

test("writeInteger stores each width little-endian, two's complement for negatives", () => {
  const target = new Uint8Array(8);

  writeInteger(target, 0, 0x1234n, 2);
  assert.deepEqual([...target.subarray(0, 2)], [0x34, 0x12]);

  writeInteger(target, 0, 0x0102030405060708n, 8);
  assert.deepEqual([...target], [0x08, 0x07, 0x06, 0x05, 0x04, 0x03, 0x02, 0x01]);

  // -1 is all ones at any width.
  writeInteger(target, 0, -1n, 4);
  assert.deepEqual([...target.subarray(0, 4)], [0xff, 0xff, 0xff, 0xff]);

  // -2 in one byte is 0xfe.
  writeInteger(target, 5, -2n, 1);
  assert.strictEqual(target[5], 0xfe);
});

test('readUint16 and readUint32 decode little-endian values at offsets', () => {
  const bytes = Uint8Array.from([0xff, 0xcd, 0xab, 0x78, 0x56, 0x34, 0x12]);
  assert.equal(readUint16(bytes, 1), 0xabcd);
  assert.equal(readUint32(bytes, 3), 0x1234_5678);
  assert.equal(readUint32(Uint8Array.from([0xff, 0xff, 0xff, 0xff]), 0), 0xffff_ffff);
});

test('readUint64 decodes full 64-bit values without precision loss', () => {
  const bytes = Uint8Array.from([0xff, 0x08, 0x07, 0x06, 0x05, 0x04, 0x03, 0x02, 0x01]);
  assert.equal(readUint64(bytes, 1), 0x0102_0304_0506_0708n);
  assert.equal(readUint64(new Uint8Array(8).fill(0xff), 0), 0xffff_ffff_ffff_ffffn);
});

test("readInt64 decodes signed two's-complement values", () => {
  assert.equal(readInt64(new Uint8Array(8).fill(0xff), 0), -1n);
  assert.equal(
    readInt64(Uint8Array.from([0x08, 0x07, 0x06, 0x05, 0x04, 0x03, 0x02, 0x01]), 0),
    0x0102_0304_0506_0708n
  );
});
