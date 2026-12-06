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

import { decode } from '#link/elf';
import { memoryBinarySource } from '#link/source';
import { R_RISCV_HI20 } from '#relocation';

const textEncoder = new TextEncoder();

const TEXT_OFFSET = 64;
const RELA_OFFSET = 68;
const SYMTAB_OFFSET = 92;
const STRTAB_OFFSET = 212;
const WIDE_ADDEND = 0x20_0000_0000_0001n;

/** Build a string table and its name offsets. */
const stringTable = (names: readonly string[]): { bytes: Uint8Array; offsets: number[] } => {
  const offsets: number[] = [];
  let text = '\0';
  for (const name of names) {
    offsets.push(text.length);
    text += `${name}\0`;
  }
  return { bytes: textEncoder.encode(text), offsets };
};

/** Write an unsigned integer into an ELF fixture. */
const writeInteger = (bytes: Uint8Array, offset: number, value: bigint, size: number): void => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let index = 0; index < size; index += 1) {
    view.setUint8(offset + index, Number((value >> BigInt(index * 8)) & 0xffn));
  }
};

/** Write one ELF64 section header into a fixture. */
const writeSectionHeader = (
  bytes: Uint8Array,
  index: number,
  fields: Readonly<{
    nameOffset: number;
    type: number;
    flags?: bigint;
    offset: bigint;
    size: bigint;
    link?: number;
    info?: number;
    alignment?: bigint;
    entrySize?: bigint;
  }>
): void => {
  const shoff = Number(new DataView(bytes.buffer).getBigUint64(40, true));
  const offset = shoff + index * 64;
  writeInteger(bytes, offset, BigInt(fields.nameOffset), 4);
  writeInteger(bytes, offset + 4, BigInt(fields.type), 4);
  writeInteger(bytes, offset + 8, fields.flags ?? 0n, 8);
  writeInteger(bytes, offset + 24, fields.offset, 8);
  writeInteger(bytes, offset + 32, fields.size, 8);
  writeInteger(bytes, offset + 40, BigInt(fields.link ?? 0), 4);
  writeInteger(bytes, offset + 44, BigInt(fields.info ?? 0), 4);
  writeInteger(bytes, offset + 48, fields.alignment ?? 0n, 8);
  writeInteger(bytes, offset + 56, fields.entrySize ?? 0n, 8);
};

/** Write one ELF64 symbol into a fixture. */
const writeSymbol = (
  bytes: Uint8Array,
  index: number,
  nameOffset: number,
  value: bigint,
  size: bigint,
  info: number,
  sectionIndex: number
): void => {
  const offset = SYMTAB_OFFSET + index * 24;
  writeInteger(bytes, offset, BigInt(nameOffset), 4);
  bytes[offset + 4] = info;
  writeInteger(bytes, offset + 6, BigInt(sectionIndex), 2);
  writeInteger(bytes, offset + 8, value, 8);
  writeInteger(bytes, offset + 16, size, 8);
};

/** Build a small ET_REL object directly, without involving the assembler. */
const objectFixture = (): Uint8Array => {
  const strings = stringTable(['_start', 'target', 'external', 'absolute']);
  const sectionNames = stringTable([
    '.text',
    '.bss',
    '.rela.text',
    '.symtab',
    '.strtab',
    '.shstrtab',
  ]);
  const shstrtabOffset = STRTAB_OFFSET + strings.bytes.byteLength;
  const shoff = (shstrtabOffset + sectionNames.bytes.byteLength + 7) & ~7;
  const bytes = new Uint8Array(shoff + 7 * 64);

  bytes.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1], 0);
  writeInteger(bytes, 16, 1n, 2); // ET_REL
  writeInteger(bytes, 18, 243n, 2); // EM_RISCV
  writeInteger(bytes, 20, 1n, 4);
  writeInteger(bytes, 40, BigInt(shoff), 8);
  writeInteger(bytes, 48, 5n, 4);
  writeInteger(bytes, 52, 64n, 2);
  writeInteger(bytes, 58, 64n, 2);
  writeInteger(bytes, 60, 7n, 2);
  writeInteger(bytes, 62, 6n, 2);

  bytes.set([0x13, 0x00, 0x00, 0x00], TEXT_OFFSET);
  bytes.set(strings.bytes, STRTAB_OFFSET);
  bytes.set(sectionNames.bytes, shstrtabOffset);

  // One relocation: target's high 20 bits, with an addend beyond 2^53.
  writeInteger(bytes, RELA_OFFSET, 0n, 8);
  writeInteger(bytes, RELA_OFFSET + 8, (2n << 32n) | BigInt(R_RISCV_HI20), 8);
  writeInteger(bytes, RELA_OFFSET + 16, WIDE_ADDEND, 8);

  writeSymbol(bytes, 1, strings.offsets[0]!, 0n, 4n, 0x10, 1);
  writeSymbol(bytes, 2, strings.offsets[1]!, 4n, 0n, 0x10, 1);
  writeSymbol(bytes, 3, strings.offsets[2]!, 0n, 0n, 0x10, 0);
  writeSymbol(bytes, 4, strings.offsets[3]!, 42n, 0n, 0x10, 0xfff1);

  writeSectionHeader(bytes, 1, {
    nameOffset: sectionNames.offsets[0]!,
    type: 1,
    flags: 6n,
    offset: BigInt(TEXT_OFFSET),
    size: 4n,
    alignment: 4n,
  });
  writeSectionHeader(bytes, 2, {
    nameOffset: sectionNames.offsets[1]!,
    type: 8,
    flags: 3n,
    // NOBITS offsets are not file ranges and must never be read.
    offset: 0xffff_ffffn,
    size: 16n,
    alignment: 8n,
  });
  writeSectionHeader(bytes, 3, {
    nameOffset: sectionNames.offsets[2]!,
    type: 4,
    offset: BigInt(RELA_OFFSET),
    size: 24n,
    link: 4,
    info: 1,
    alignment: 8n,
    entrySize: 24n,
  });
  writeSectionHeader(bytes, 4, {
    nameOffset: sectionNames.offsets[3]!,
    type: 2,
    offset: BigInt(SYMTAB_OFFSET),
    size: 120n,
    link: 5,
    info: 1,
    alignment: 8n,
    entrySize: 24n,
  });
  writeSectionHeader(bytes, 5, {
    nameOffset: sectionNames.offsets[4]!,
    type: 3,
    offset: BigInt(STRTAB_OFFSET),
    size: BigInt(strings.bytes.byteLength),
    alignment: 1n,
  });
  writeSectionHeader(bytes, 6, {
    nameOffset: sectionNames.offsets[5]!,
    type: 3,
    offset: BigInt(shstrtabOffset),
    size: BigInt(sectionNames.bytes.byteLength),
    alignment: 1n,
  });
  return bytes;
};

const decodeFixture = async (bytes = objectFixture()): ReturnType<typeof decode> =>
  decode(memoryBinarySource(bytes, 'input.o'));

test('decode reads content sections, symbols, and signed 64-bit RELA addends', async () => {
  const object = await decodeFixture();

  assert.equal(object.name, 'input.o');
  assert.equal(object.flags, 5);
  assert.deepEqual(object.sections, [
    {
      name: '.text',
      type: 1,
      flags: 6n,
      alignment: 4n,
      data: Uint8Array.from([0x13, 0x00, 0x00, 0x00]),
      size: 4n,
      relocations: [{ offset: 0n, type: R_RISCV_HI20, symbolIndex: 2, addend: WIDE_ADDEND }],
    },
    {
      name: '.bss',
      type: 8,
      flags: 3n,
      alignment: 8n,
      data: new Uint8Array(),
      size: 16n,
      relocations: [],
    },
  ]);
  assert.deepEqual(
    object.symbols.map(({ name, value, size, binding, type, sectionIndex, sectionName }) => ({
      name,
      value,
      size,
      binding,
      type,
      sectionIndex,
      sectionName,
    })),
    [
      { name: '', value: 0n, size: 0n, binding: 0, type: 0, sectionIndex: 0, sectionName: null },
      {
        name: '_start',
        value: 0n,
        size: 4n,
        binding: 1,
        type: 0,
        sectionIndex: 1,
        sectionName: '.text',
      },
      {
        name: 'target',
        value: 4n,
        size: 0n,
        binding: 1,
        type: 0,
        sectionIndex: 1,
        sectionName: '.text',
      },
      {
        name: 'external',
        value: 0n,
        size: 0n,
        binding: 1,
        type: 0,
        sectionIndex: 0,
        sectionName: null,
      },
      {
        name: 'absolute',
        value: 42n,
        size: 0n,
        binding: 1,
        type: 0,
        sectionIndex: 0xfff1,
        sectionName: null,
      },
    ]
  );
});

test('decode preserves negative relocation addends', async () => {
  const bytes = objectFixture();
  writeInteger(bytes, RELA_OFFSET + 16, BigInt.asUintN(64, -4n), 8);
  const object = await decodeFixture(bytes);
  assert.equal(object.sections[0]?.relocations[0]?.addend, -4n);
});

test('decode rejects invalid ELF headers and truncated input', async () => {
  const cases = [
    {
      name: 'magic',
      change: (bytes: Uint8Array) => {
        bytes[0] = 0;
      },
      message: /not an ELF file/,
    },
    {
      name: 'class',
      change: (bytes: Uint8Array) => {
        bytes[4] = 1;
      },
      message: /not 64-bit/,
    },
    {
      name: 'byte order',
      change: (bytes: Uint8Array) => {
        bytes[5] = 2;
      },
      message: /not little-endian/,
    },
    {
      name: 'identification version',
      change: (bytes: Uint8Array) => {
        bytes[6] = 0;
      },
      message: /unsupported ELF identification version/,
    },
    {
      name: 'object type',
      change: (bytes: Uint8Array) => writeInteger(bytes, 16, 2n, 2),
      message: /not ET_REL/,
    },
    {
      name: 'machine',
      change: (bytes: Uint8Array) => writeInteger(bytes, 18, 62n, 2),
      message: /not for RISC-V/,
    },
  ];

  for (const { name, change, message } of cases) {
    const bytes = objectFixture();
    change(bytes);
    await assert.rejects(decodeFixture(bytes), message, name);
  }
  await assert.rejects(
    decode(memoryBinarySource(objectFixture().slice(0, 32), 'short.o')),
    /short\.o: ELF header lies outside the file/
  );
});

test('decode rejects content data outside the file', async () => {
  const bytes = objectFixture();
  const shoff = Number(new DataView(bytes.buffer).getBigUint64(40, true));
  writeInteger(bytes, shoff + 64 + 24, BigInt(bytes.byteLength), 8);
  await assert.rejects(decodeFixture(bytes), /section 1 data lies outside the file/);
});

test('decode validates section, symbol, and relocation metadata', async () => {
  const shoff = Number(new DataView(objectFixture().buffer).getBigUint64(40, true));
  const cases = [
    {
      name: 'extended section numbering',
      change: (bytes: Uint8Array) => writeInteger(bytes, 60, 0n, 2),
      message: /extended section numbering is not supported/,
    },
    {
      name: 'section-name table index',
      change: (bytes: Uint8Array) => writeInteger(bytes, 62, 99n, 2),
      message: /invalid section name string table index/,
    },
    {
      name: 'symbol string-table link',
      change: (bytes: Uint8Array) => writeInteger(bytes, shoff + 4 * 64 + 40, 99n, 4),
      message: /symbol table has an invalid string table link/,
    },
    {
      name: 'symbol section index',
      change: (bytes: Uint8Array) => writeInteger(bytes, SYMTAB_OFFSET + 24 + 6, 99n, 2),
      message: /invalid symbol section index 99/,
    },
    {
      name: 'relocation symbol index',
      change: (bytes: Uint8Array) =>
        writeInteger(bytes, RELA_OFFSET + 8, (99n << 32n) | BigInt(R_RISCV_HI20), 8),
      message: /relocation references invalid symbol index 99/,
    },
  ];

  for (const { name, change, message } of cases) {
    const bytes = objectFixture();
    change(bytes);
    await assert.rejects(decodeFixture(bytes), message, name);
  }

  const truncated = objectFixture().slice(0, shoff + 32);
  await assert.rejects(decodeFixture(truncated), /section header table lies outside the file/);
});
