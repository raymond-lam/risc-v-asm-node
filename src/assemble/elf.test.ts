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
import { Readable } from 'node:stream';
import test from 'node:test';

import { computeElfParts, writeElfStream } from '#assemble/elf';
import type { LayoutSummary, SectionChunk, SectionInfo, SymbolInfo } from '#assemble/layout';
import {
  ELF64_EHDR_SIZE,
  ELF64_RELA_ENTSIZE,
  ELF64_SHDR_SIZE,
  ELF64_SYMTAB_ENTSIZE,
  EM_RISCV,
  ET_REL,
  SHF_ALLOC,
  SHF_EXECINSTR,
  SHF_WRITE,
  SHN_ABS,
  SHN_UNDEF,
  SHT_NOBITS,
  SHT_PROGBITS,
  SHT_RISCV_ATTRIBUTES,
  STB_GLOBAL,
  STB_LOCAL,
} from '#elf';

type ElfParts = ReturnType<typeof computeElfParts>;

const section = (
  name: string,
  size: number,
  options: Readonly<{
    alignment?: number;
    relocations?: SectionInfo['relocations'];
    flags?: string | null;
    sectionType?: string | null;
  }> = {}
): SectionInfo => ({
  name,
  size,
  alignment: options.alignment ?? (name === '.text' ? 4 : 8),
  relocations: options.relocations ?? [],
  flags: options.flags ?? null,
  sectionType: options.sectionType ?? null,
});

const summary = (
  sections: readonly SectionInfo[],
  symbols: ReadonlyMap<string, SymbolInfo> = new Map(),
  hasCompressed = false,
  globalLabels: ReadonlySet<string> = new Set()
): LayoutSummary => ({
  symbols,
  hasCompressed,
  globalLabels,
  sections: new Map(sections.map((info) => [info.name, info])),
});

const view = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const readU16 = (bytes: Uint8Array, offset: number): number => view(bytes).getUint16(offset, true);
const readU32 = (bytes: Uint8Array, offset: number): number => view(bytes).getUint32(offset, true);
const readU64 = (bytes: Uint8Array, offset: number): number =>
  Number(view(bytes).getBigUint64(offset, true));

const readString = (bytes: Uint8Array, offset: number): string => {
  const end = bytes.indexOf(0, offset);
  return new TextDecoder().decode(bytes.subarray(offset, end));
};

const trailer = (parts: ElfParts, name: string): ElfParts['trailerSections'][number] => {
  const result = parts.trailerSections.find((entry) => entry.name === name);
  assert.ok(result, `missing trailer ${name}`);
  return result;
};

type SectionRow = Readonly<{
  name: string;
  type: number;
  flags: number;
  offset: number;
  size: number;
  link: number;
  info: number;
  alignment: number;
  entrySize: number;
}>;

/** Decode just the section headers needed to inspect computeElfParts output. */
const sectionRows = (parts: ElfParts): SectionRow[] => {
  const names = trailer(parts, '.shstrtab').data;
  return Array.from({ length: parts.shdrTable.length / ELF64_SHDR_SIZE }, (_, index) => {
    const offset = index * ELF64_SHDR_SIZE;
    return {
      name: readString(names, readU32(parts.shdrTable, offset)),
      type: readU32(parts.shdrTable, offset + 4),
      flags: readU64(parts.shdrTable, offset + 8),
      offset: readU64(parts.shdrTable, offset + 24),
      size: readU64(parts.shdrTable, offset + 32),
      link: readU32(parts.shdrTable, offset + 40),
      info: readU32(parts.shdrTable, offset + 44),
      alignment: readU64(parts.shdrTable, offset + 48),
      entrySize: readU64(parts.shdrTable, offset + 56),
    };
  });
};

const symbolRows = (parts: ElfParts) => {
  const strings = trailer(parts, '.strtab').data;
  const symbols = trailer(parts, '.symtab').data;
  return Array.from({ length: symbols.length / ELF64_SYMTAB_ENTSIZE }, (_, index) => {
    const offset = index * ELF64_SYMTAB_ENTSIZE;
    return {
      name: readString(strings, readU32(symbols, offset)),
      bind: (symbols[offset + 4] ?? 0) >> 4,
      shndx: readU16(symbols, offset + 6),
      value: readU64(symbols, offset + 8),
    };
  });
};

const relocationRows = (parts: ElfParts, name: string) => {
  const relocations = trailer(parts, name).data;
  return Array.from({ length: relocations.length / ELF64_RELA_ENTSIZE }, (_, index) => {
    const offset = index * ELF64_RELA_ENTSIZE;
    const info = readU64(relocations, offset + 8);
    const addend = Number(view(relocations).getBigInt64(offset + 16, true));
    return {
      offset: readU64(relocations, offset),
      symbolIndex: Math.floor(info / 0x1_0000_0000),
      type: info & 0xffff_ffff,
      addend,
    };
  });
};

const concatenate = (...chunks: readonly Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
};

const collect = async (chunks: AsyncIterable<Uint8Array>): Promise<Uint8Array> => {
  const collected: Uint8Array[] = [];
  for await (const chunk of chunks) collected.push(chunk);
  return concatenate(...collected);
};

test('computeElfParts lays out the ELF header and content sections without NOBITS file space', () => {
  const parts = computeElfParts(
    summary(
      [
        section('.text', 4),
        section('.data', 3, { alignment: 1 }),
        section('.rodata', 1, { alignment: 1 }),
        section('.bss', 16),
        section('.init', 2, { alignment: 2, flags: 'ax', sectionType: 'progbits' }),
      ],
      new Map(),
      true
    )
  );

  assert.equal(parts.ehdr.length, ELF64_EHDR_SIZE);
  assert.equal(readU16(parts.ehdr, 16), ET_REL);
  assert.equal(readU16(parts.ehdr, 18), EM_RISCV);
  assert.equal(readU16(parts.ehdr, 56), 0);
  assert.equal(readU32(parts.ehdr, 48), 1);
  assert.deepEqual(parts.contentSections, [
    { name: '.text', offset: 64, size: 4, noBits: false },
    { name: '.data', offset: 68, size: 3, noBits: false },
    { name: '.rodata', offset: 71, size: 1, noBits: false },
    { name: '.bss', offset: 72, size: 16, noBits: true },
    { name: '.init', offset: 72, size: 2, noBits: false },
  ]);

  const rows = sectionRows(parts);
  assert.deepEqual(
    rows.map((row) => row.name),
    ['', '.text', '.data', '.rodata', '.bss', '.init', '.symtab', '.strtab', '.shstrtab']
  );
  assert.equal(
    readU16(parts.ehdr, 62),
    rows.findIndex((row) => row.name === '.shstrtab')
  );
  assert.equal(rows[1]?.alignment, 2);
  assert.equal(rows[1]?.flags, SHF_ALLOC | SHF_EXECINSTR);
  assert.equal(rows[4]?.type, SHT_NOBITS);
  assert.equal(rows[4]?.flags, SHF_ALLOC | SHF_WRITE);
  assert.equal(rows[5]?.type, SHT_PROGBITS);
  assert.equal(rows[5]?.flags, SHF_ALLOC | SHF_EXECINSTR);
});

test('computeElfParts links per-section RELA and orders local and global symbols', () => {
  const parts = computeElfParts(
    summary(
      [
        section('.text', 4, {
          relocations: [
            { offset: 0, section: '.text', type: 17, symbolName: 'external', addend: 4 },
          ],
        }),
        section('.data', 8, {
          relocations: [{ offset: 4, section: '.data', type: 2, symbolName: 'zLocal', addend: 8 }],
        }),
      ],
      new Map<string, SymbolInfo>([
        ['zLocal', { address: 4, section: '.text', global: false }],
        ['aLocal', { address: 0, section: '.data', global: false }],
        ['global', { address: 4, section: '.text', global: true }],
        ['absolute', { address: 42, section: null, global: true }],
        ['external', { address: null, section: null, global: true }],
      ]),
      false,
      new Set(['undeclared'])
    )
  );

  const rows = sectionRows(parts);
  assert.deepEqual(
    rows.map((row) => row.name),
    [
      '',
      '.text',
      '.data',
      '.rodata',
      '.bss',
      '.rela.text',
      '.rela.data',
      '.symtab',
      '.strtab',
      '.shstrtab',
    ]
  );
  const symtabIndex = rows.findIndex((row) => row.name === '.symtab');
  const strtabIndex = rows.findIndex((row) => row.name === '.strtab');
  for (const [name, target] of [
    ['.rela.text', '.text'],
    ['.rela.data', '.data'],
  ] as const) {
    const row = rows.find((candidate) => candidate.name === name);
    assert.equal(row?.link, symtabIndex);
    assert.equal(
      row?.info,
      rows.findIndex((candidate) => candidate.name === target)
    );
    assert.equal(row?.entrySize, ELF64_RELA_ENTSIZE);
  }
  assert.equal(rows[symtabIndex]?.link, strtabIndex);
  assert.equal(rows[symtabIndex]?.info, 3);

  const textIndex = rows.findIndex((row) => row.name === '.text');
  const dataIndex = rows.findIndex((row) => row.name === '.data');
  assert.deepEqual(symbolRows(parts), [
    { name: '', bind: STB_LOCAL, shndx: 0, value: 0 },
    { name: 'aLocal', bind: STB_LOCAL, shndx: dataIndex, value: 0 },
    { name: 'zLocal', bind: STB_LOCAL, shndx: textIndex, value: 4 },
    { name: 'absolute', bind: STB_GLOBAL, shndx: SHN_ABS, value: 42 },
    { name: 'external', bind: STB_GLOBAL, shndx: SHN_UNDEF, value: 0 },
    { name: 'global', bind: STB_GLOBAL, shndx: textIndex, value: 4 },
    { name: 'undeclared', bind: STB_GLOBAL, shndx: SHN_UNDEF, value: 0 },
  ]);
  assert.deepEqual(relocationRows(parts, '.rela.text'), [
    { offset: 0, symbolIndex: 4, type: 17, addend: 4 },
  ]);
  assert.deepEqual(relocationRows(parts, '.rela.data'), [
    { offset: 4, symbolIndex: 2, type: 2, addend: 8 },
  ]);
});

test('computeElfParts emits optional psABI march attributes with the compressed atom', () => {
  const plain = computeElfParts(summary([]));
  assert.equal(
    plain.trailerSections.some((entry) => entry.name === '.riscv.attributes'),
    false
  );

  const withoutCompressed = computeElfParts(summary([]), true);
  const withCompressed = computeElfParts(summary([], new Map(), true), true);
  const plainAttributes = trailer(withoutCompressed, '.riscv.attributes');
  const compressedAttributes = trailer(withCompressed, '.riscv.attributes');
  // psABI layout: 'A', vendor sub-section (uint32 size, "riscv\0"), then a
  // Tag_File sub-sub-section (uleb tag, uint32 size) of tag/value pairs.
  assert.deepEqual(
    plainAttributes.data,
    Uint8Array.from([
      0x41, 0x20, 0x00, 0x00, 0x00, 0x72, 0x69, 0x73, 0x63, 0x76, 0x00, 0x01, 0x16, 0x00, 0x00,
      0x00, 0x04, 0x10, 0x05, 0x72, 0x76, 0x36, 0x34, 0x69, 0x32, 0x70, 0x31, 0x5f, 0x6d, 0x32,
      0x70, 0x30, 0x00,
    ])
  );
  assert.match(new TextDecoder().decode(plainAttributes.data), /rv64i2p1_m2p0/);
  assert.doesNotMatch(new TextDecoder().decode(plainAttributes.data), /c2p0/);
  assert.match(new TextDecoder().decode(compressedAttributes.data), /rv64i2p1_m2p0_c2p0/);
  const attributeRow = sectionRows(withCompressed).find((row) => row.name === '.riscv.attributes');
  assert.equal(attributeRow?.type, SHT_RISCV_ATTRIBUTES);
  assert.equal(attributeRow?.link, 0);
  assert.equal(attributeRow?.info, 0);
});

test('writeElfStream streams text and places interleaved data at computed offsets', async () => {
  const parts = computeElfParts(
    summary([
      section('.text', 6),
      section('.data', 3, { alignment: 4 }),
      section('.rodata', 1, { alignment: 1 }),
      section('.bss', 8),
    ])
  );
  const chunks: SectionChunk[] = [
    { section: '.text', bytes: Uint8Array.from([1, 2]) },
    { section: '.data', bytes: Uint8Array.from([0xaa]) },
    { section: '.text', bytes: Uint8Array.from([3, 4, 5, 6]) },
    { section: '.bss', bytes: Uint8Array.from([0xee, 0xee]) },
    { section: '.data', bytes: Uint8Array.from([0xbb, 0xcc]) },
    { section: '.rodata', bytes: Uint8Array.from([0xdd]) },
  ];
  const stream = writeElfStream(Readable.from(chunks), parts);
  const header = await stream.next();
  assert.ok(!header.done);
  assert.strictEqual(header.value, parts.ehdr);
  const firstText = await stream.next();
  assert.ok(!firstText.done);
  assert.strictEqual(firstText.value, chunks[0]?.bytes);
  const output = concatenate(header.value, firstText.value, await collect(stream));

  const content = new Map(parts.contentSections.map((entry) => [entry.name, entry]));
  const text = content.get('.text');
  const data = content.get('.data');
  const rodata = content.get('.rodata');
  assert.ok(text && data && rodata);
  assert.deepEqual(
    output.subarray(text.offset, text.offset + text.size),
    Uint8Array.from([1, 2, 3, 4, 5, 6])
  );
  assert.deepEqual(
    output.subarray(data.offset, data.offset + data.size),
    Uint8Array.from([0xaa, 0xbb, 0xcc])
  );
  assert.deepEqual(
    output.subarray(rodata.offset, rodata.offset + rodata.size),
    Uint8Array.from([0xdd])
  );
  assert.deepEqual(output.subarray(70, data.offset), new Uint8Array(data.offset - 70));
  assert.equal(output.length, readU64(parts.ehdr, 40) + parts.shdrTable.length);
  assert.deepEqual(output.subarray(readU64(parts.ehdr, 40)), parts.shdrTable);
});
