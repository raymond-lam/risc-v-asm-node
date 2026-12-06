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

import { bytes16, bytes32, bytes64BigInt } from '#utils/bytes';

const EI_NIDENT = 16;

export const ELFCLASS64 = 2;
export const ELFDATA2LSB = 1;
export const EV_CURRENT = 1;

export const ET_REL = 1;
export const EM_RISCV = 243;

export const SHT_NULL = 0;
export const SHT_PROGBITS = 1;
export const SHT_SYMTAB = 2;
export const SHT_STRTAB = 3;
export const SHT_RELA = 4;
export const SHT_NOBITS = 8;
export const SHT_RISCV_ATTRIBUTES = 0x7000_0003;

export const SHF_WRITE = 0x1;
export const SHF_ALLOC = 0x2;
export const SHF_EXECINSTR = 0x4;

export const STB_LOCAL = 0;
export const STB_GLOBAL = 1;
export const STB_WEAK = 2;
export const STT_NOTYPE = 0;

export const SHN_UNDEF = 0;
export const SHN_ABS = 0xfff1;

export const ELF64_EHDR_SIZE = 64;
export const ELF64_SHDR_SIZE = 64;
export const ELF64_SYMTAB_ENTSIZE = 24;
export const ELF64_RELA_ENTSIZE = 24;

/** Fields serialized in an Elf64_Shdr. */
export type ElfSectionHeader = Readonly<{
  nameOffset: number;
  type: number;
  flags: bigint;
  addr: bigint;
  offset: bigint;
  size: bigint;
  link: number;
  info: number;
  addralign: bigint;
  entsize: bigint;
}>;

/** Fields serialized in an Elf64_Sym. */
export type ElfSymbolEntry = Readonly<{
  nameOffset: number;
  value: bigint;
  size: bigint;
  info: number;
  shndx: number;
}>;

/** Build the leading identification bytes shared by ELF64 object and executable files. */
export const elfIdent = (): Uint8Array => {
  const buf = new Uint8Array(EI_NIDENT);
  buf[0] = 0x7f;
  buf[1] = 0x45; // 'E'
  buf[2] = 0x4c; // 'L'
  buf[3] = 0x46; // 'F'
  buf[4] = ELFCLASS64;
  buf[5] = ELFDATA2LSB;
  buf[6] = EV_CURRENT;
  buf[7] = 0; // EI_OSABI
  return buf;
};

/** Serialize one 64-byte Elf64_Shdr in little-endian field order. */
export const sectionHeader = (section: ElfSectionHeader): Uint8Array => {
  const buf = new Uint8Array(ELF64_SHDR_SIZE);
  buf.set(bytes32(section.nameOffset), 0);
  buf.set(bytes32(section.type), 4);
  buf.set(bytes64BigInt(section.flags), 8);
  buf.set(bytes64BigInt(section.addr), 16);
  buf.set(bytes64BigInt(section.offset), 24);
  buf.set(bytes64BigInt(section.size), 32);
  buf.set(bytes32(section.link), 40);
  buf.set(bytes32(section.info), 44);
  buf.set(bytes64BigInt(section.addralign), 48);
  buf.set(bytes64BigInt(section.entsize), 56);
  return buf;
};

/** Serialize one 24-byte Elf64_Sym in little-endian field order. */
export const symEntry = (symbol: ElfSymbolEntry): Uint8Array => {
  const buf = new Uint8Array(ELF64_SYMTAB_ENTSIZE);
  buf.set(bytes32(symbol.nameOffset), 0);
  buf[4] = symbol.info & 0xff;
  buf[5] = 0; // st_other
  buf.set(bytes16(symbol.shndx), 6);
  buf.set(bytes64BigInt(symbol.value), 8);
  buf.set(bytes64BigInt(symbol.size), 16);
  return buf;
};

/**
 * Build a NUL-terminated string table and its name offsets.
 *
 * @param names - Names to append after the required initial empty string.
 * @returns The string table bytes and a map from each name to its final offset.
 */
export const buildStringTable = (
  names: readonly string[]
): { table: Uint8Array; offsets: ReadonlyMap<string, number> } => {
  const offsets = new Map<string, number>();
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [new Uint8Array(1)];
  offsets.set('', 0);
  let total = 1;
  for (const name of names) {
    offsets.set(name, total);
    const encoded = encoder.encode(name);
    chunks.push(encoded);
    chunks.push(new Uint8Array(1));
    total += encoded.length + 1;
  }
  const table = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    table.set(chunk, pos);
    pos += chunk.length;
  }
  return { table, offsets };
};
