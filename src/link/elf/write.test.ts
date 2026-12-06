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

import { writeExec } from '#link/elf';
import type { SectionPlacement } from '#link/placement';
import type { ResolvedSymbol } from '#link/resolve-symbols';

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

const placement = (
  outputName: string,
  address: bigint,
  size: bigint,
  flags: bigint,
  noBits = false
): SectionPlacement => ({
  outputName,
  address,
  alignment: 4n,
  size,
  flags,
  noBits,
  inputs: [],
});

const view = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const uint16 = (bytes: Uint8Array, offset: number): number => view(bytes).getUint16(offset, true);
const uint32 = (bytes: Uint8Array, offset: number): number => view(bytes).getUint32(offset, true);
const uint64 = (bytes: Uint8Array, offset: number): bigint =>
  view(bytes).getBigUint64(offset, true);

/** Decode section names and fields using only the ELF file layout. */
const sections = (bytes: Uint8Array) => {
  const shoff = Number(uint64(bytes, 40));
  const count = uint16(bytes, 60);
  const shstrndx = uint16(bytes, 62);
  const headers = Array.from({ length: count }, (_, index) => {
    const offset = shoff + index * 64;
    return {
      nameOffset: uint32(bytes, offset),
      type: uint32(bytes, offset + 4),
      flags: uint64(bytes, offset + 8),
      address: uint64(bytes, offset + 16),
      offset: uint64(bytes, offset + 24),
      size: uint64(bytes, offset + 32),
      link: uint32(bytes, offset + 40),
      info: uint32(bytes, offset + 44),
      alignment: uint64(bytes, offset + 48),
      entrySize: uint64(bytes, offset + 56),
    };
  });
  const strings = headers[shstrndx]!;
  const table = bytes.subarray(Number(strings.offset), Number(strings.offset + strings.size));
  return headers.map((header) => {
    let end = header.nameOffset;
    while (table[end] !== 0) end += 1;
    return { ...header, name: textDecoder.decode(table.subarray(header.nameOffset, end)) };
  });
};

const symbol = (name: string, address: bigint, weak = false): ResolvedSymbol => ({
  name,
  address,
  global: true,
  weak,
});

test('writeExec emits a valid ET_EXEC header, load segment, and text section', () => {
  const output = writeExec(
    [placement('.text', 0x10000n, 4n, 6n)],
    new Map([['.text', Uint8Array.from([0x13, 0, 0, 0])]]),
    new Map([
      ['zeta', symbol('zeta', 0x10000n)],
      ['alpha', symbol('alpha', 0x10000n, true)],
    ]),
    0x10000n,
    5
  );
  const bytes = output.bytes;

  assert.deepEqual(bytes.slice(0, 7), Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]));
  assert.equal(uint16(bytes, 16), 2); // ET_EXEC
  assert.equal(uint16(bytes, 18), 243); // EM_RISCV
  assert.equal(uint32(bytes, 20), 1);
  assert.equal(uint64(bytes, 24), 0x10000n);
  assert.equal(uint64(bytes, 32), 64n);
  assert.equal(uint32(bytes, 48), 5);
  assert.equal(uint16(bytes, 52), 64);
  assert.equal(uint16(bytes, 54), 56);
  assert.equal(uint16(bytes, 56), 3);
  assert.equal(uint16(bytes, 58), 64);
  assert.equal(output.entry, 0x10000n);
  assert.equal(output.phnum, 3);
  assert.equal(output.shnum, 5);

  // The first program header covers the ELF headers and the four text bytes.
  assert.equal(uint32(bytes, 64), 1); // PT_LOAD
  assert.equal(uint32(bytes, 68), 5); // PF_R | PF_X
  assert.equal(uint64(bytes, 72), 0n);
  assert.equal(uint64(bytes, 80), 0x10000n);
  assert.equal(uint64(bytes, 88), 0x10000n);
  assert.equal(uint64(bytes, 96), 236n);
  assert.equal(uint64(bytes, 104), 236n);
  assert.equal(uint64(bytes, 112), 0x1000n);
  assert.equal(uint32(bytes, 64 + 2 * 56), 0x6474e551); // PT_GNU_STACK

  const headers = sections(bytes);
  assert.deepEqual(
    headers.map(({ name }) => name),
    ['', '.text', '.symtab', '.strtab', '.shstrtab']
  );
  const text = headers[1]!;
  assert.equal(text.type, 1); // SHT_PROGBITS
  assert.equal(text.flags, 6n);
  assert.equal(text.address, 0x10000n);
  assert.equal(text.offset, 232n);
  assert.equal(text.size, 4n);
  assert.deepEqual(bytes.slice(232, 236), Uint8Array.from([0x13, 0, 0, 0]));

  const symtab = headers[2]!;
  assert.equal(symtab.type, 2); // SHT_SYMTAB
  assert.equal(symtab.link, 3);
  assert.equal(symtab.info, 1); // One null symbol precedes the globals.
  assert.equal(symtab.entrySize, 24n);
  assert.equal(symtab.size, 72n);

  // Global symbols are sorted; weak binding is preserved in st_info.
  const strtab = headers[3]!;
  assert.deepEqual(
    bytes.slice(Number(strtab.offset), Number(strtab.offset + strtab.size)),
    textEncoder.encode('\0\0alpha\0zeta\0')
  );
  const symbolOffset = Number(symtab.offset);
  assert.equal(uint32(bytes, symbolOffset + 24), 2);
  assert.equal(bytes[symbolOffset + 24 + 4], 0x20); // STB_WEAK | STT_NOTYPE
  assert.equal(uint16(bytes, symbolOffset + 24 + 6), 1);
  assert.equal(uint64(bytes, symbolOffset + 24 + 8), 0x10000n);
  assert.equal(bytes[symbolOffset + 48 + 4], 0x10); // STB_GLOBAL | STT_NOTYPE
  assert.equal(uint32(bytes, symbolOffset + 48), 8); // "alpha\0" precedes "zeta".
});

test('writeExec gives NOBITS sections memory size without file bytes', () => {
  const output = writeExec(
    [placement('.data', 0x20000n, 4n, 3n), placement('.bss', 0x20004n, 8n, 3n, true)],
    new Map([
      ['.data', Uint8Array.from([1, 2, 3, 4])],
      ['.bss', new Uint8Array()],
    ]),
    new Map(),
    0x10000n,
    0
  );
  const bytes = output.bytes;
  const headers = sections(bytes);
  assert.deepEqual(
    headers.map(({ name }) => name),
    ['', '.data', '.bss', '.symtab', '.strtab', '.shstrtab']
  );

  const data = headers[1]!;
  const bss = headers[2]!;
  assert.equal(data.type, 1);
  assert.equal(bss.type, 8); // SHT_NOBITS
  assert.equal(bss.address, 0x20004n);
  assert.equal(bss.offset, 0n);
  assert.equal(bss.size, 8n);
  assert.deepEqual(
    bytes.slice(Number(data.offset), Number(data.offset + data.size)),
    Uint8Array.from([1, 2, 3, 4])
  );

  // The RW segment includes initialized file bytes and the following BSS memory.
  const dataProgramHeader = 64 + 56;
  assert.equal(uint32(bytes, dataProgramHeader), 1);
  assert.equal(uint32(bytes, dataProgramHeader + 4), 6); // PF_R | PF_W
  assert.equal(uint64(bytes, dataProgramHeader + 8), data.offset);
  assert.equal(uint64(bytes, dataProgramHeader + 16), 0x20000n);
  assert.equal(uint64(bytes, dataProgramHeader + 32), 4n);
  assert.equal(uint64(bytes, dataProgramHeader + 40), 12n);
});
