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

import { readInt64, readUint16, readUint32, readUint64, toBufferSize } from '#utils/bytes';
import type { InputObject, InputSection, InputSymbol } from '#link/elf/types';
import type { InputRelocation } from '#relocation';
import { assertSourceRange } from '#link/source';
import type { BinarySource } from '#link/source';

import {
  ELF64_EHDR_SIZE,
  ELF64_RELA_ENTSIZE,
  ELF64_SHDR_SIZE,
  ELF64_SYMTAB_ENTSIZE,
  ELFCLASS64,
  ELFDATA2LSB,
  EM_RISCV,
  ET_REL,
  EV_CURRENT,
  SHN_ABS,
  SHN_UNDEF,
  SHT_NOBITS,
  SHT_NULL,
  SHT_RELA,
  SHT_RISCV_ATTRIBUTES,
  SHT_STRTAB,
  SHT_SYMTAB,
} from '#elf';

const SHT_REL = 9;
const SHT_GROUP = 17;
const SHT_SYMTAB_SHNDX = 18;
const textDecoder = new TextDecoder();

type SectionHeader = Readonly<{
  nameOffset: number;
  name: string;
  type: number;
  flags: bigint;
  offset: bigint;
  size: bigint;
  link: number;
  info: number;
  alignment: bigint;
  entrySize: bigint;
}>;

/** Validate the ELF identification bytes and the required RISC-V ET_REL header fields. */
const validateHeader = (bytes: Uint8Array, name: string): void => {
  if (bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
    throw new Error(`${name}: not an ELF file`);
  }
  if (bytes[4] !== ELFCLASS64) throw new Error(`${name}: ELF object is not 64-bit`);
  if (bytes[5] !== ELFDATA2LSB) throw new Error(`${name}: ELF object is not little-endian`);
  if (bytes[6] !== EV_CURRENT) {
    throw new Error(`${name}: unsupported ELF identification version`);
  }
  if (readUint16(bytes, 16) !== ET_REL) throw new Error(`${name}: ELF object is not ET_REL`);
  if (readUint16(bytes, 18) !== EM_RISCV) {
    throw new Error(`${name}: ELF object is not for RISC-V`);
  }
};

/** Read all section headers before resolving their names. */
const decodeSectionHeaders = async (
  source: BinarySource,
  elfHeader: Uint8Array
): Promise<readonly SectionHeader[]> => {
  const tableOffset = readUint64(elfHeader, 40);
  const entrySize = readUint16(elfHeader, 58);
  const count = readUint16(elfHeader, 60);
  if (entrySize !== ELF64_SHDR_SIZE) {
    throw new Error(`${source.name}: unsupported section header entry size ${entrySize}`);
  }
  if (count === 0) {
    throw new Error(`${source.name}: extended section numbering is not supported`);
  }
  const table = await source.read(
    tableOffset,
    BigInt(count * ELF64_SHDR_SIZE),
    'section header table'
  );

  const headers: SectionHeader[] = [];
  for (let index = 0; index < count; index += 1) {
    const offset = index * ELF64_SHDR_SIZE;
    const type = readUint32(table, offset + 4);
    const fileOffset = readUint64(table, offset + 24);
    const size = readUint64(table, offset + 32);
    if (type !== SHT_NOBITS) {
      assertSourceRange(source, fileOffset, size, `section ${index} data`);
    }
    headers.push({
      nameOffset: readUint32(table, offset),
      name: '',
      type,
      flags: readUint64(table, offset + 8),
      offset: fileOffset,
      size,
      link: readUint32(table, offset + 40),
      info: readUint32(table, offset + 44),
      alignment: readUint64(table, offset + 48),
      entrySize: readUint64(table, offset + 56),
    });
  }
  return headers;
};

/** Return a copy of one section's file bytes, or an empty array for NOBITS. */
const sectionData = async (
  source: BinarySource,
  section: SectionHeader,
  description: string
): Promise<Uint8Array> =>
  section.type === SHT_NOBITS
    ? new Uint8Array()
    : source.read(section.offset, section.size, description);

/** Read a NUL-terminated string at an offset within a string table. */
const decodeString = (
  name: string,
  table: Uint8Array,
  offset: number,
  description: string
): string => {
  if (!Number.isInteger(offset) || offset < 0 || offset >= table.byteLength) {
    throw new Error(`${name}: ${description} is outside its string table`);
  }
  const end = table.indexOf(0, offset);
  if (end < 0) throw new Error(`${name}: ${description} is not NUL-terminated`);
  return textDecoder.decode(table.subarray(offset, end));
};

/** Resolve section names through the section-header string table. */
const resolveSectionNames = async (
  source: BinarySource,
  elfHeader: Uint8Array,
  headers: readonly SectionHeader[]
): Promise<readonly SectionHeader[]> => {
  const stringTableIndex = readUint16(elfHeader, 62);
  const stringTableHeader = headers[stringTableIndex];
  if (stringTableHeader === undefined || stringTableIndex === SHN_UNDEF) {
    throw new Error(`${source.name}: invalid section name string table index`);
  }
  if (stringTableHeader.type !== SHT_STRTAB) {
    throw new Error(`${source.name}: section name table is not a string table`);
  }
  const strings = await sectionData(source, stringTableHeader, `section ${stringTableIndex} data`);
  return headers.map((header, index) => ({
    ...header,
    name: decodeString(source.name, strings, header.nameOffset, `section ${index} name`),
  }));
};

/** Validate the fixed-size entry metadata shared by symbol and relocation tables. */
const assertFixedEntries = (
  source: BinarySource,
  section: SectionHeader,
  entrySize: bigint,
  description: string
): void => {
  if (section.entrySize !== entrySize || section.size % entrySize !== 0n) {
    throw new Error(`${source.name}: ${description} has invalid entry sizing`);
  }
};

/** Resolve the section name for a symbol, handling undefined and absolute symbols. */
const symbolSectionName = (
  source: BinarySource,
  headers: readonly SectionHeader[],
  sectionIndex: number
): string | null => {
  if (sectionIndex === SHN_UNDEF || sectionIndex === SHN_ABS) return null;
  const section = headers[sectionIndex];
  if (section === undefined || sectionIndex === 0) {
    throw new Error(`${source.name}: invalid symbol section index ${sectionIndex}`);
  }
  return section.name;
};

/** Read the object's first ELF symbol table and its linked string table. */
const decodeSymbols = async (
  source: BinarySource,
  headers: readonly SectionHeader[]
): Promise<readonly InputSymbol[]> => {
  const symbolTable = headers.find((header) => header.type === SHT_SYMTAB);
  if (!symbolTable) return [];
  assertFixedEntries(source, symbolTable, BigInt(ELF64_SYMTAB_ENTSIZE), 'symbol table');
  const stringTableHeader = headers[symbolTable.link];
  if (stringTableHeader === undefined || stringTableHeader.type !== SHT_STRTAB) {
    throw new Error(`${source.name}: symbol table has an invalid string table link`);
  }
  const table = await source.read(symbolTable.offset, symbolTable.size, 'symbol table');
  const strings = await sectionData(source, stringTableHeader, `section ${symbolTable.link} data`);
  const symbols: InputSymbol[] = [];
  for (let offset = 0n; offset < symbolTable.size; offset += BigInt(ELF64_SYMTAB_ENTSIZE)) {
    const entryOffset = toBufferSize(offset, `symbol ${symbols.length} offset`);
    const rawInfo = table[entryOffset + 4]!;
    const sectionIndex = readUint16(table, entryOffset + 6);
    symbols.push({
      name: decodeString(
        source.name,
        strings,
        readUint32(table, entryOffset),
        `symbol ${symbols.length} name`
      ),
      value: readUint64(table, entryOffset + 8),
      size: readUint64(table, entryOffset + 16),
      binding: rawInfo >>> 4,
      type: rawInfo & 0x0f,
      sectionIndex,
      sectionName: symbolSectionName(source, headers, sectionIndex),
    });
  }
  return symbols;
};

/** Read RELA tables and group their entries by target section-header index. */
const decodeRelocations = async (
  source: BinarySource,
  headers: readonly SectionHeader[],
  symbolCount: number
): Promise<ReadonlyMap<number, readonly InputRelocation[]>> => {
  const result = new Map<number, InputRelocation[]>();
  for (const tableHeader of headers) {
    if (tableHeader.type !== SHT_RELA) continue;
    assertFixedEntries(
      source,
      tableHeader,
      BigInt(ELF64_RELA_ENTSIZE),
      `relocation section ${tableHeader.name}`
    );
    const target = headers[tableHeader.info];
    const symbolTable = headers[tableHeader.link];
    if (!target || tableHeader.info === SHN_UNDEF) {
      throw new Error(
        `${source.name}: relocation section ${tableHeader.name} has an invalid target`
      );
    }
    if (!symbolTable || symbolTable.type !== SHT_SYMTAB) {
      throw new Error(
        `${source.name}: relocation section ${tableHeader.name} has an invalid symbol table link`
      );
    }
    const table = await source.read(
      tableHeader.offset,
      tableHeader.size,
      `relocation section ${tableHeader.name}`
    );
    const relocations = result.get(tableHeader.info) ?? [];
    result.set(tableHeader.info, relocations);
    for (let offset = 0n; offset < tableHeader.size; offset += BigInt(ELF64_RELA_ENTSIZE)) {
      const entryOffset = toBufferSize(offset, 'relocation offset');
      const info = readUint64(table, entryOffset + 8);
      const symbolIndex = Number(info >> 32n);
      if (symbolIndex >= symbolCount) {
        throw new Error(
          `${source.name}: relocation references invalid symbol index ${symbolIndex}`
        );
      }
      relocations.push({
        offset: readUint64(table, entryOffset),
        // Preserve the numeric type verbatim so every R_RISCV_* value is supported.
        type: Number(info & 0xffff_ffffn),
        symbolIndex,
        addend: readInt64(table, entryOffset + 16),
      });
    }
  }
  return result;
};

/** Return whether a section contains linkable data rather than ELF metadata. */
const isContentSection = (section: SectionHeader): boolean =>
  section.type !== SHT_NULL &&
  section.type !== SHT_SYMTAB &&
  section.type !== SHT_STRTAB &&
  section.type !== SHT_RELA &&
  section.type !== SHT_REL &&
  section.type !== SHT_GROUP &&
  section.type !== SHT_SYMTAB_SHNDX &&
  section.type !== SHT_RISCV_ATTRIBUTES;

/** Convert content headers to public sections and attach their relocations. */
const contentSections = async (
  source: BinarySource,
  headers: readonly SectionHeader[],
  relocations: ReadonlyMap<number, readonly InputRelocation[]>
): Promise<readonly InputSection[]> => {
  const sections: InputSection[] = [];
  for (const [index, header] of headers.entries()) {
    if (!isContentSection(header)) continue;
    sections.push({
      name: header.name,
      type: header.type,
      flags: header.flags,
      alignment: header.alignment,
      data: await sectionData(source, header, `section ${index} data`),
      size: header.size,
      relocations: relocations.get(index) ?? [],
    });
  }
  return sections;
};

/**
 * Decode an ELF64 little-endian RISC-V ET_REL object through random-access reads.
 * All table ranges and integer representations are validated before use.
 *
 * @param source - Binary input to decode.
 * @returns The object's content sections, symbols, relocations, and ELF flags.
 */
const decode = async (source: BinarySource): Promise<InputObject> => {
  const elfHeader = await source.read(0n, BigInt(ELF64_EHDR_SIZE), 'ELF header');
  validateHeader(elfHeader, source.name);
  const unnamedHeaders = await decodeSectionHeaders(source, elfHeader);
  const headers = await resolveSectionNames(source, elfHeader, unnamedHeaders);
  const symbols = await decodeSymbols(source, headers);
  const relocations = await decodeRelocations(source, headers, symbols.length);
  return {
    name: source.name,
    sections: await contentSections(source, headers, relocations),
    symbols,
    flags: readUint32(elfHeader, 48),
  };
};

export default decode;
