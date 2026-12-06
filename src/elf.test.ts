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

import { buildStringTable, elfIdent, sectionHeader, symEntry } from '#elf';

/** Create a DataView over a byte array without copying its buffer. */
const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

test('elfIdent writes the ELF64 little-endian identification bytes', () => {
  assert.deepEqual(
    elfIdent(),
    Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  );
});

test('sectionHeader serializes 64-bit fields without truncation', () => {
  const header = sectionHeader({
    nameOffset: 0x1234,
    type: 1,
    flags: 0x1_0000_0003n,
    addr: 0x1_0000_0004n,
    offset: 0x1_0000_0005n,
    size: 0x1_0000_0006n,
    link: 7,
    info: 8,
    addralign: 0x1_0000_0009n,
    entsize: 24n,
  });
  const view = viewOf(header);

  assert.equal(header.length, 64);
  assert.equal(view.getUint32(0, true), 0x1234);
  assert.equal(view.getUint32(4, true), 1);
  assert.equal(view.getBigUint64(8, true), 0x1_0000_0003n);
  assert.equal(view.getBigUint64(16, true), 0x1_0000_0004n);
  assert.equal(view.getBigUint64(24, true), 0x1_0000_0005n);
  assert.equal(view.getBigUint64(32, true), 0x1_0000_0006n);
  assert.equal(view.getUint32(40, true), 7);
  assert.equal(view.getUint32(44, true), 8);
  assert.equal(view.getBigUint64(48, true), 0x1_0000_0009n);
  assert.equal(view.getBigUint64(56, true), 24n);
});

test('symEntry serializes 64-bit value and size without truncation', () => {
  const entry = symEntry({
    nameOffset: 0x1234,
    info: 0x12,
    shndx: 0x2345,
    value: 0x1_0000_0006n,
    size: 0x1_0000_0007n,
  });
  const view = viewOf(entry);

  assert.equal(entry.length, 24);
  assert.equal(view.getUint32(0, true), 0x1234);
  assert.equal(view.getUint8(4), 0x12);
  assert.equal(view.getUint8(5), 0);
  assert.equal(view.getUint16(6, true), 0x2345);
  assert.equal(view.getBigUint64(8, true), 0x1_0000_0006n);
  assert.equal(view.getBigUint64(16, true), 0x1_0000_0007n);
});

test('buildStringTable starts with NUL and returns ordered byte offsets', () => {
  const { table, offsets } = buildStringTable(['.text', '.data']);

  assert.deepEqual(
    table,
    Uint8Array.from([0, 0x2e, 0x74, 0x65, 0x78, 0x74, 0, 0x2e, 0x64, 0x61, 0x74, 0x61, 0])
  );
  assert.equal(offsets.get(''), 0);
  assert.equal(offsets.get('.text'), 1);
  assert.equal(offsets.get('.data'), 7);
});

test('buildStringTable handles empty and non-ASCII names', () => {
  const empty = buildStringTable([]);
  assert.deepEqual(empty.table, Uint8Array.from([0]));
  assert.equal(empty.offsets.get(''), 0);

  const { table, offsets } = buildStringTable(['é', '.text']);
  assert.deepEqual(table, Uint8Array.from([0, 0xc3, 0xa9, 0, 0x2e, 0x74, 0x65, 0x78, 0x74, 0]));
  assert.equal(offsets.get('é'), 1);
  assert.equal(offsets.get('.text'), 4);
});

test('buildStringTable keeps duplicate names and points the offset at the last copy', () => {
  const { table, offsets } = buildStringTable(['dup', 'dup']);

  assert.deepEqual(table, Uint8Array.from([0, 0x64, 0x75, 0x70, 0, 0x64, 0x75, 0x70, 0]));
  assert.equal(offsets.get('dup'), 5);
});
