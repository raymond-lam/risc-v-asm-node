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

/* oxlint-disable func-style -- The export-default const uses a named arrow function. */
/* oxlint-disable complexity -- computeSectionLayout and computeElfParts are inherently complex state machines for ELF layout */

import type { RelocationSpec } from '#assemble/parse';
import type { LayoutSummary, SectionChunk, SectionInfo, SymbolInfo } from '#assemble/layout';
import {
  SECTION_ORDER,
  TEXT_SECTION,
  sectionDefaultAlignment,
  sectionDefaultFlags,
  sectionIsNoBits,
} from '#assemble/layout';
import { bytes16, bytes32, bytes64 } from '#utils/bytes';

// ---------------------------------------------------------------------------
// ELF constants
// ---------------------------------------------------------------------------

const EI_NIDENT = 16;
const ELFCLASS64 = 2;
const ELFDATA2LSB = 1;
const EV_CURRENT = 1;

const ET_REL = 1;
const EM_RISCV = 243;
const EF_RISCV_RVC = 0x1;

const SHT_PROGBITS = 1;
const SHT_SYMTAB = 2;
const SHT_STRTAB = 3;
const SHT_RELA = 4;
const SHT_NULL = 0;
const SHT_NOBITS = 8;
const SHT_RISCV_ATTRIBUTES = 0x7000_0003;

// RISC-V attribute tags (A-format).
const TAG_FILE = 0x1;
const TAG_RISCV_STACK_ALIGN = 0x4;
const TAG_RISCV_ARCH = 0x5;

// Tag_RISCV_stack_align defaults to 16 for RV32I/RV64I; 4 applies only to RV32E.
const RISCV_STACK_ALIGN = 16;

const SHF_WRITE = 0x1;
const SHF_ALLOC = 0x2;
const SHF_EXECINSTR = 0x4;

const SHN_UNDEF = 0;
const SHN_ABS = 0xfff1;

const STT_NOTYPE = 0;
const STB_LOCAL = 0;
const STB_GLOBAL = 1;

const ELF64_EHDR_SIZE = 64;
const ELF64_SHDR_SIZE = 64;
const ELF64_SYMTAB_ENTSIZE = 24;
const ELF64_RELA_ENTSIZE = 24;

// Section index constants for content sections (fixed positions).
const SEC_TEXT = 1;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Serialize a signed 64-bit value as little-endian bytes.
 *
 * @param value - Signed 64-bit integer.
 * @returns An 8-byte little-endian Uint8Array.
 */
const bytes64Signed = (value: number): Uint8Array => {
  const u64 = value >= 0 ? value : value + 0x1_0000_0000_0000_0000;
  return bytes64(u64);
};

/** Leading identification bytes for ELF. */
const elfIdent = (): Uint8Array => {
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

/**
 * Build the 64-byte ELF header.
 *
 * @param shoff - File offset of the section header table.
 * @param shstrndx - Section string table index.
 * @param flags - e_flags value.
 * @param shnum - Number of section headers.
 * @returns The ELF header.
 */
const elfHeader = (shoff: number, shstrndx: number, flags: number, shnum: number): Uint8Array => {
  const buf = new Uint8Array(ELF64_EHDR_SIZE);
  buf.set(elfIdent(), 0);
  buf.set(bytes16(ET_REL), 16); // e_type
  buf.set(bytes16(EM_RISCV), 18); // e_machine
  buf.set(bytes32(EV_CURRENT), 20); // e_version
  buf.set(bytes64(0), 24); // e_entry
  buf.set(bytes64(0), 32); // e_phoff
  buf.set(bytes64(shoff), 40); // e_shoff
  buf.set(bytes32(flags), 48); // e_flags
  buf.set(bytes16(ELF64_EHDR_SIZE), 52); // e_ehsize
  buf.set(bytes16(0), 54); // e_phentsize = 0
  buf.set(bytes16(0), 56); // e_phnum = 0
  buf.set(bytes16(ELF64_SHDR_SIZE), 58); // e_shentsize
  buf.set(bytes16(shnum), 60); // e_shnum
  buf.set(bytes16(shstrndx), 62); // e_shstrndx
  return buf;
};

/**
 * Build a 64-byte section header.
 */
const sectionHeader = (
  name: number,
  type: number,
  flags: number,
  addr: number,
  offset: number,
  size: number,
  link: number,
  info: number,
  addralign: number,
  entsize: number
): Uint8Array => {
  const buf = new Uint8Array(ELF64_SHDR_SIZE);
  buf.set(bytes32(name), 0);
  buf.set(bytes32(type), 4);
  buf.set(bytes64(flags), 8);
  buf.set(bytes64(addr), 16);
  buf.set(bytes64(offset), 24);
  buf.set(bytes64(size), 32);
  buf.set(bytes32(link), 40);
  buf.set(bytes32(info), 44);
  buf.set(bytes64(addralign), 48);
  buf.set(bytes64(entsize), 56);
  return buf;
};

/**
 * Serialize one Elf64_Sym (24 bytes).
 */
const symEntry = (
  stName: number,
  stValue: number,
  stSize: number,
  stInfo: number,
  stShndx: number
): Uint8Array => {
  const buf = new Uint8Array(ELF64_SYMTAB_ENTSIZE);
  buf.set(bytes32(stName), 0);
  buf[4] = stInfo & 0xff;
  buf[5] = 0;
  buf.set(bytes16(stShndx), 6);
  buf.set(bytes64(stValue), 8);
  buf.set(bytes64(stSize), 16);
  return buf;
};

/**
 * Serialize one Elf64_Rela (24 bytes).
 */
const relaEntry = (rOffset: number, rInfo: number, rAddend: number): Uint8Array => {
  const buf = new Uint8Array(ELF64_RELA_ENTSIZE);
  buf.set(bytes64(rOffset), 0);
  buf.set(bytes64(rInfo), 8);
  buf.set(bytes64Signed(rAddend), 16);
  return buf;
};

/**
 * Build a string table from a list of names.
 */
const buildStrTable = (
  names: readonly string[]
): { table: Uint8Array; offsets: Map<string, number> } => {
  const offsets = new Map<string, number>();
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  chunks.push(new Uint8Array(1));
  offsets.set('', 0);
  for (const name of names) {
    const offset = chunks.reduce((sum, c) => sum + c.length, 0);
    offsets.set(name, offset);
    chunks.push(encoder.encode(name));
    chunks.push(new Uint8Array(1));
  }
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const table = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    table.set(chunk, pos);
    pos += chunk.length;
  }
  return { table, offsets };
};

/**
 * Build the section string table with all section names.
 */
const buildShstrtab = (
  sectionNames: readonly string[]
): { table: Uint8Array; offsets: Map<string, number> } => {
  return buildStrTable(sectionNames);
};

// ---------------------------------------------------------------------------
// Symbol classification
// ---------------------------------------------------------------------------

type SymMeta = {
  readonly name: string;
  readonly value: number;
  readonly shndx: number;
  readonly isGlobal: boolean;
};

/**
 * Build the sorted symbol-table entries.
 */
/**
 * Build the sorted symbol-table entries from the merged symbol namespace.
 *
 * Every name the object defines comes from `symbols`; every referenced or
 * `.globl`-declared name the object does not define becomes one undefined
 * symbol, listed once regardless of how many ways it was mentioned.
 *
 * @param symbols - Merged label and --defsym symbol definitions.
 * @param references - Symbol references collected during layout.
 * @param globalLabels - Raw `.globl` declarations.
 * @param sectionIndexMap - Section name to section header index.
 * @returns The symbol-table entries, led by the reserved null entry.
 */
const buildSymEntries = (
  symbols: ReadonlyMap<string, SymbolInfo>,
  globalLabels: ReadonlySet<string>,
  sectionIndexMap: ReadonlyMap<string, number>
): SymMeta[] => {
  const locals: SymMeta[] = [];
  const globals: SymMeta[] = [];
  for (const [name, info] of symbols) {
    // No address means the name was only referenced, so it stays undefined.
    if (info.address === null) {
      globals.push({ name, value: 0, shndx: SHN_UNDEF, isGlobal: true });
      continue;
    }
    const entry: SymMeta = {
      name,
      value: info.address,
      shndx: info.section === null ? SHN_ABS : (sectionIndexMap.get(info.section) ?? SEC_TEXT),
      isGlobal: info.global,
    };
    if (info.global) globals.push(entry);
    else locals.push(entry);
  }
  locals.sort((a, b) => a.name.localeCompare(b.name));

  // A .globl may name something the source never mentions at all.
  for (const name of globalLabels) {
    if (!symbols.has(name)) globals.push({ name, value: 0, shndx: SHN_UNDEF, isGlobal: true });
  }
  globals.sort((a, b) => a.name.localeCompare(b.name));

  return [{ name: '', value: 0, shndx: 0, isGlobal: false }, ...locals, ...globals];
};

// ---------------------------------------------------------------------------
// ULEB128 encoding
// ---------------------------------------------------------------------------

const uleb128 = (value: number): Uint8Array => {
  const bytes: number[] = [];
  do {
    let byte = value & 0x7f;
    value >>= 7;
    if (value !== 0) byte |= 0x80;
    bytes.push(byte);
  } while (value !== 0);
  return Uint8Array.from(bytes);
};

// ---------------------------------------------------------------------------
// RISC-V attributes section
// ---------------------------------------------------------------------------

const buildRiscvAttributes = (stackAlign: number, archString: string): Uint8Array => {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  chunks.push(Uint8Array.from([0x41, 0x01, 0x00]));
  const subChunks: Uint8Array[] = [];
  const stackAlignBytes = uleb128(stackAlign);
  subChunks.push(uleb128(TAG_RISCV_STACK_ALIGN));
  subChunks.push(uleb128(stackAlignBytes.length));
  subChunks.push(stackAlignBytes);
  const archBytes = encoder.encode(archString);
  subChunks.push(uleb128(TAG_RISCV_ARCH));
  subChunks.push(uleb128(archBytes.length + 1));
  subChunks.push(archBytes);
  subChunks.push(new Uint8Array(1));
  const subTotal = subChunks.reduce((sum, c) => sum + c.length, 0);
  const subPayload = new Uint8Array(subTotal);
  let subOff = 0;
  for (const c of subChunks) {
    subPayload.set(c, subOff);
    subOff += c.length;
  }
  chunks.push(uleb128(TAG_FILE));
  chunks.push(uleb128(subPayload.length));
  chunks.push(subPayload);
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    result.set(c, off);
    off += c.length;
  }
  return result;
};

// ---------------------------------------------------------------------------
// Buffer builders
// ---------------------------------------------------------------------------

const buildSymtabBuffer = (
  entries: readonly SymMeta[],
  strOffsets: ReadonlyMap<string, number>
): Uint8Array => {
  const buf = new Uint8Array(entries.length * ELF64_SYMTAB_ENTSIZE);
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!;
    const nameOff = strOffsets.get(e.name) ?? 0;
    const binding = e.isGlobal ? STB_GLOBAL : STB_LOCAL;
    const info = (binding << 4) | STT_NOTYPE;
    buf.set(symEntry(nameOff, e.value, 0, info, e.shndx), i * ELF64_SYMTAB_ENTSIZE);
  }
  return buf;
};

const buildRelaBuffer = (
  relocations: readonly RelocationSpec[],
  symIdx: ReadonlyMap<string, number>
): Uint8Array => {
  const buf = new Uint8Array(relocations.length * ELF64_RELA_ENTSIZE);
  for (let i = 0; i < relocations.length; i++) {
    const rel = relocations[i]!;
    const idx = symIdx.get(rel.symbolName) ?? 0;
    const rInfo = idx * 0x1_0000_0000 + rel.type;
    buf.set(relaEntry(rel.offset, rInfo, rel.addend), i * ELF64_RELA_ENTSIZE);
  }
  return buf;
};

// ---------------------------------------------------------------------------
// Section layout
// ---------------------------------------------------------------------------

/** Default state for content sections that may be absent from sectionStates. */
const defaultSectionInfo = (name: string, hasCompressed: boolean): SectionInfo => {
  const fallback = sectionDefaultAlignment(name);
  return {
    name,
    size: 0,
    alignment: name === TEXT_SECTION && hasCompressed ? 2 : fallback,
    relocations: [],
    flags: null,
    sectionType: null,
  };
};

/**
 * Map a section's source-level type to an ELF `sh_type`.
 *
 * @param name - Section name.
 * @param sectionType - Declared type (`progbits`/`nobits`) or null.
 * @returns `SHT_NOBITS` for non-file-bearing sections, else `SHT_PROGBITS`.
 */
const sectionElfType = (name: string, sectionType: string | null): number =>
  sectionIsNoBits(name, sectionType) ? SHT_NOBITS : SHT_PROGBITS;

/**
 * Name of the relocation section that targets a given content section.
 *
 * @param name - Target section name.
 * @returns `.rela` concatenated with the (dot-prefixed) section name.
 */
const relaSectionName = (name: string): string =>
  name.startsWith('.') ? `.rela${name}` : `.rela.${name}`;

/**
 * Map a section's source-level flag letters to ELF `sh_flags`.
 *
 * @param name - Section name.
 * @param flags - Declared flag letters or null (uses defaults).
 * @returns The `SHF_*` bit mask.
 */
const sectionElfFlags = (name: string, flags: string | null): number => {
  const letters = flags ?? sectionDefaultFlags(name);
  let value = 0;
  for (const letter of letters) {
    if (letter === 'a') value |= SHF_ALLOC;
    else if (letter === 'w') value |= SHF_WRITE;
    else if (letter === 'x') value |= SHF_EXECINSTR;
    // Other gas letters (M/G/T/S/o/…) do not map to ELF sh_flags here.
  }
  return value;
};

/**
 * Compute the section list, indices, and file offsets for the ELF output.
 *
 * @returns section name list (in header-table order), index map, and per-section metadata.
 */
type SectionLayoutEntry = Readonly<{
  name: string;
  type: number;
  flags: number;
  size: number;
  addralign: number;
  entsize: number;
  link: number;
  info: number;
  offset: number;
}>;

/**
 * Compute the section list, indices, and file offsets for the ELF output.
 *
 * Content sections (built-in and arbitrary) come first in `contentNames`
 * order, followed by one `.rela.<name>` per relocated section, then the
 * metadata sections. NOBITS sections occupy no file space: their offset is
 * recorded but `fileOffset` does not advance past them.
 *
 * @returns Section entries, index map, ordered content names, offsets, and flags.
 */
const computeSectionLayout = (
  sections: ReadonlyMap<string, SectionInfo>,
  symtabSize: number,
  strtabSize: number,
  shstrtabSize: number,
  attrSize: number,
  hasCompressed: boolean,
  emitAttributes: boolean,
  symtabLink: number,
  symtabInfo: number
): {
  entries: SectionLayoutEntry[];
  indexMap: Map<string, number>;
  contentNames: string[];
  shoff: number;
  shstrndx: number;
  flags: number;
} => {
  const entries: SectionLayoutEntry[] = [];
  const indexMap = new Map<string, number>();

  // Conventional sections are always emitted; any extra section the source
  // defined follows them.
  const contentNames = [
    ...SECTION_ORDER,
    ...[...sections.keys()].filter((name) => !SECTION_ORDER.includes(name)),
  ];

  // One `.rela.<name>` per content section that carries relocations.
  const relaDefs = contentNames
    .map((name) => ({ rela: relaSectionName(name), target: name }))
    .filter((def) => (sections.get(def.target)?.relocations.length ?? 0) > 0);

  const symIndex = 1 + contentNames.length + relaDefs.length;
  const strIndex = symIndex + 1;
  const shstrIndex = strIndex + 1;
  const attrIndex = emitAttributes ? shstrIndex + 1 : 0;

  // 0: NULL
  indexMap.set('', 0);
  entries.push({
    name: '',
    type: SHT_NULL,
    flags: 0,
    size: 0,
    addralign: 0,
    entsize: 0,
    link: 0,
    info: 0,
    offset: 0,
  });

  // 1-N: Content sections
  for (const name of contentNames) {
    const state = sections.get(name) ?? defaultSectionInfo(name, hasCompressed);
    const index = entries.length;
    indexMap.set(name, index);
    // Compressed .text always uses alignment 2.
    const addralign =
      name === TEXT_SECTION && hasCompressed
        ? 2
        : state.alignment !== 0
          ? state.alignment
          : sectionDefaultAlignment(name);
    entries.push({
      name,
      type: sectionElfType(name, state.sectionType),
      flags: sectionElfFlags(name, state.flags),
      size: state.size,
      addralign,
      entsize: 0,
      link: 0,
      info: 0,
      offset: 0, // set below
    });
  }

  // Rela sections (only if non-empty)
  for (const def of relaDefs) {
    const relocs = sections.get(def.target)?.relocations ?? [];
    const index = entries.length;
    indexMap.set(def.rela, index);
    const targetIndex = indexMap.get(def.target) ?? 0;
    entries.push({
      name: def.rela,
      type: SHT_RELA,
      flags: 0,
      size: relocs.length * ELF64_RELA_ENTSIZE,
      addralign: 4,
      entsize: ELF64_RELA_ENTSIZE,
      link: symIndex,
      info: targetIndex,
      offset: 0,
    });
  }

  // .symtab
  indexMap.set('.symtab', symIndex);
  entries.push({
    name: '.symtab',
    type: SHT_SYMTAB,
    flags: 0,
    size: symtabSize,
    addralign: 8,
    entsize: ELF64_SYMTAB_ENTSIZE,
    link: symtabLink,
    info: symtabInfo,
    offset: 0,
  });

  // .strtab
  indexMap.set('.strtab', strIndex);
  entries.push({
    name: '.strtab',
    type: SHT_STRTAB,
    flags: 0,
    size: strtabSize,
    addralign: 1,
    entsize: 0,
    link: 0,
    info: 0,
    offset: 0,
  });

  // .shstrtab
  indexMap.set('.shstrtab', shstrIndex);
  entries.push({
    name: '.shstrtab',
    type: SHT_STRTAB,
    flags: 0,
    size: shstrtabSize,
    addralign: 1,
    entsize: 0,
    link: 0,
    info: 0,
    offset: 0,
  });

  // Optional .riscv.attributes
  if (emitAttributes) {
    indexMap.set('.riscv.attributes', attrIndex);
    entries.push({
      name: '.riscv.attributes',
      type: SHT_RISCV_ATTRIBUTES,
      flags: 0,
      size: attrSize,
      addralign: 1,
      entsize: 0,
      link: 0,
      info: 0,
      offset: 0,
    });
  }

  // Compute file offsets in header order.
  let fileOffset = ELF64_EHDR_SIZE;

  // Content sections: NOBITS records an aligned offset but does not advance.
  for (const name of contentNames) {
    const idx = indexMap.get(name)!;
    const e = entries[idx]!;
    if (e.addralign > 1) {
      const misalignment = fileOffset % e.addralign;
      if (misalignment > 0) fileOffset += e.addralign - misalignment;
    }
    entries[idx] = { ...e, offset: fileOffset };
    if (e.type !== SHT_NOBITS) fileOffset += e.size;
  }

  // Rela and metadata sections advance normally.
  for (let i = 1 + contentNames.length; i < entries.length; i++) {
    const e = entries[i]!;
    if (e.addralign > 1) {
      const misalignment = fileOffset % e.addralign;
      if (misalignment > 0) fileOffset += e.addralign - misalignment;
    }
    entries[i] = { ...e, offset: fileOffset };
    fileOffset += e.size;
  }

  const shoff = fileOffset;

  // e_flags
  const flags = hasCompressed ? EF_RISCV_RVC : 0;

  return { entries, indexMap, contentNames, shoff, shstrndx: shstrIndex, flags };
};

/**
 * Build the section header table from layout entries.
 */
const buildSectionHeaders = (
  entries: readonly SectionLayoutEntry[],
  shstrOffsets: ReadonlyMap<string, number>
): Uint8Array => {
  const buf = new Uint8Array(entries.length * ELF64_SHDR_SIZE);
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!;
    const nameOff = shstrOffsets.get(e.name) ?? 0;
    buf.set(
      sectionHeader(
        nameOff,
        e.type,
        e.flags,
        0,
        e.offset,
        e.size,
        e.link,
        e.info,
        e.addralign,
        e.entsize
      ),
      i * ELF64_SHDR_SIZE
    );
  }
  return buf;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * An intermediate representation of the ELF sections that can be assembled
 * into a complete file by yielding the header, text chunks, and trailer
 * portions in sequence.
 */
/** One content section, in file order, with the metadata the writer needs. */
type ContentSection = Readonly<{
  name: string;
  offset: number;
  size: number;
  noBits: boolean;
}>;

/** One trailer (non-content) section, in file order, with its bytes. */
type TrailerSection = Readonly<{ name: string; offset: number; data: Uint8Array }>;

type ElfParts = Readonly<{
  readonly ehdr: Uint8Array;
  /** Content sections in file order (includes `.text`, which the writer streams). */
  readonly contentSections: readonly ContentSection[];
  /** Rela/symtab/strtab/shstrtab/attributes sections in file order. */
  readonly trailerSections: readonly TrailerSection[];
  readonly shdrTable: Uint8Array;
}>;

/**
 * Compute all ELF section pieces needed to write a complete ELF64 ET_REL
 * object with support for .text, .data, .rodata, .bss sections.
 *
 * ELF-specific section types and flags are derived here from each section's
 * name; the layout summary itself carries no object-format details.
 *
 * @param summary - Sections, symbols, and flags from pass 1.
 * @param marchAttr - Whether to emit .riscv.attributes section.
 * @returns Pre-computed ELF parts.
 */
export const computeElfParts = (summary: LayoutSummary, marchAttr?: boolean): ElfParts => {
  const { sections, globalLabels, hasCompressed } = summary;
  const emitAttributes = marchAttr === true;

  // Build .riscv.attributes content if requested.
  const archParts: string[] = ['rv64i2p1_m2p0'];
  if (hasCompressed) archParts.push('c2p0');
  const archString = archParts.join('_');
  const attrData = emitAttributes
    ? buildRiscvAttributes(RISCV_STACK_ALIGN, archString)
    : new Uint8Array(0);

  // Content sections in header order: conventional sections always, then any
  // extra section the source declared.
  const contentNames = [
    ...SECTION_ORDER,
    ...[...sections.keys()].filter((name) => !SECTION_ORDER.includes(name)),
  ];

  // Collect all section names for .shstrtab.
  // (buildStrTable implicitly adds the leading null byte for the empty name.)
  const allNames = new Set<string>(contentNames);
  for (const name of contentNames) {
    if ((sections.get(name)?.relocations.length ?? 0) > 0) allNames.add(relaSectionName(name));
  }
  allNames.add('.symtab');
  allNames.add('.strtab');
  allNames.add('.shstrtab');
  if (emitAttributes) allNames.add('.riscv.attributes');

  const shstrResult = buildShstrtab([...allNames].sort());
  const shstrData = shstrResult.table;
  const shstrOffsets = shstrResult.offsets;

  // First layout pass to obtain stable section indices (sizes filled below).
  const { indexMap } = computeSectionLayout(
    sections,
    0, // symtabSize - will update below
    0, // strtabSize
    shstrData.length,
    attrData.length,
    hasCompressed,
    emitAttributes,
    0, // symtabLink - will update
    0 // symtabInfo - will update
  );

  // Build symbol table entries.
  const symEntries = buildSymEntries(summary.symbols, globalLabels, indexMap);

  // Build symbol-name → sym-index map.
  const symIdx = new Map<string, number>();
  for (let i = 0; i < symEntries.length; i++) {
    symIdx.set(symEntries[i]!.name, i);
  }

  // Build .strtab.
  const strNames = symEntries.map((e) => e.name);
  const strResult = buildStrTable(strNames);
  const strData = strResult.table;
  const strOffsets = strResult.offsets;

  // Find first global symbol index for .symtab sh_info.
  let firstGlobal = symEntries.length;
  for (let i = 0; i < symEntries.length; i++) {
    if (symEntries[i]!.isGlobal) {
      firstGlobal = i;
      break;
    }
  }

  // Build section data buffers.
  const symtabData = buildSymtabBuffer(symEntries, strOffsets);

  // Build per-section rela buffers, keyed by `.rela.<section>`.
  const relaBuffers = new Map<string, Uint8Array>();
  for (const name of contentNames) {
    const relocs = sections.get(name)?.relocations ?? [];
    if (relocs.length > 0) relaBuffers.set(relaSectionName(name), buildRelaBuffer(relocs, symIdx));
  }

  // Symtab section index.
  const strIndex = indexMap.get('.strtab') ?? 0;

  // Recompute layout with actual sizes.
  const {
    entries: finalEntries,
    contentNames: finalContentNames,
    shoff: finalShoff,
    shstrndx: finalShstrndx,
    flags: finalFlags,
  } = computeSectionLayout(
    sections,
    symtabData.length,
    strData.length,
    shstrData.length,
    attrData.length,
    hasCompressed,
    emitAttributes,
    strIndex,
    firstGlobal
  );

  // Rebuild section header table with final layout.
  const shdrTable = buildSectionHeaders(finalEntries, shstrOffsets);

  const ehdr = elfHeader(finalShoff, finalShstrndx, finalFlags, finalEntries.length);

  const contentNameSet = new Set(finalContentNames);
  const contentSections: ContentSection[] = finalEntries
    .filter((entry) => contentNameSet.has(entry.name))
    .map((entry) => ({
      name: entry.name,
      offset: entry.offset,
      size: entry.size,
      noBits: entry.type === SHT_NOBITS,
    }));

  const dataByName = new Map<string, Uint8Array>(relaBuffers);
  dataByName.set('.symtab', symtabData);
  dataByName.set('.strtab', strData);
  dataByName.set('.shstrtab', shstrData);
  if (emitAttributes) dataByName.set('.riscv.attributes', attrData);

  const trailerSections: TrailerSection[] = finalEntries
    .filter((entry) => entry.name.length > 0 && !contentNameSet.has(entry.name))
    .flatMap((entry) => {
      const data = dataByName.get(entry.name);
      return data === undefined ? [] : [{ name: entry.name, offset: entry.offset, data }];
    });

  return { ehdr, contentSections, trailerSections, shdrTable };
};

/**
 * Write a complete ELF64 ET_REL object as an async generator that yields
 * individual file regions.  Chunks arrive tagged with their section: `.text`
 * bytes are streamed immediately (it is always the first content section),
 * while every other section's bytes are buffered and placed by section at the
 * file offsets computed in `computeElfParts`.
 *
 * Yielded regions, in order: the ELF header, streamed `.text` bytes, the
 * remaining content sections in file order, the trailer sections (rela,
 * symtab, strtab, shstrtab, attributes), and the section header table.
 *
 * @param encodeChunks - Section-tagged chunks from `encode`.
 * @param parts - Pre-computed ELF parts from `computeElfParts`.
 * @yields The ELF object as a sequence of byte chunks.
 */
export async function* writeElfStream(
  encodeChunks: AsyncIterable<SectionChunk>,
  parts: ElfParts
): AsyncGenerator<Uint8Array> {
  // `.text` is always the first content section (SECTION_ORDER); the streaming
  // path relies on it, so fail loudly rather than silently corrupt the object.
  const firstContent = parts.contentSections[0];
  if (firstContent !== undefined && firstContent.name !== TEXT_SECTION) {
    throw new Error(`internal: first content section is "${firstContent.name}", not ".text"`);
  }

  yield parts.ehdr;
  let fpos = ELF64_EHDR_SIZE;

  const textOffset =
    parts.contentSections.find((section) => section.name === TEXT_SECTION)?.offset ??
    ELF64_EHDR_SIZE;

  // Stream `.text` bytes; buffer every other section's bytes by name.
  const buffered = new Map<string, Uint8Array[]>();
  for await (const chunk of encodeChunks) {
    if (chunk.section === TEXT_SECTION) {
      if (fpos < textOffset) {
        yield new Uint8Array(textOffset - fpos);
        fpos = textOffset;
      }
      if (chunk.bytes.length > 0) {
        yield chunk.bytes;
        fpos += chunk.bytes.length;
      }
      continue;
    }
    if (chunk.bytes.length === 0) continue;
    const list = buffered.get(chunk.section);
    if (list === undefined) buffered.set(chunk.section, [chunk.bytes]);
    else list.push(chunk.bytes);
  }

  // Emit buffered content sections in file order.
  for (const section of parts.contentSections) {
    if (section.name === TEXT_SECTION || section.noBits) continue;
    const list = buffered.get(section.name);
    if (list === undefined) continue;
    if (section.offset > fpos) {
      yield new Uint8Array(section.offset - fpos);
      fpos = section.offset;
    }
    for (const bytes of list) {
      yield bytes;
      fpos += bytes.length;
    }
  }

  // Emit trailer sections in file order.
  for (const trailer of parts.trailerSections) {
    if (trailer.data.length === 0) continue;
    if (trailer.offset > fpos) {
      yield new Uint8Array(trailer.offset - fpos);
      fpos = trailer.offset;
    }
    yield trailer.data;
    fpos += trailer.data.length;
  }

  yield parts.shdrTable;
}
