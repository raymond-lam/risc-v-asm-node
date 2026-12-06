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

/* oxlint-disable func-style -- Async generators cannot be written as arrow functions. */
/* oxlint-disable complexity -- ELF layout computation is inherently a state machine. */

// ELF64 ET_EXEC writer for the linker.  Produces a static executable with
// PT_LOAD program headers, applied relocations, and a symbol table.
//
// Layout: ELF header → program headers → .text → .rodata → .data →
//         .symtab → .strtab → .shstrtab → section header table.
// .bss occupies no file space (SHT_NOBITS) but contributes to p_memsz.

import type { SectionPlacement } from '#link/placement';
import type { ResolvedSymbol } from '#link/resolve-symbols';
import {
  ELF64_EHDR_SIZE,
  ELF64_SHDR_SIZE,
  ELF64_SYMTAB_ENTSIZE,
  EM_RISCV,
  EV_CURRENT,
  SHF_ALLOC,
  SHF_EXECINSTR,
  SHF_WRITE,
  SHN_ABS,
  SHN_UNDEF,
  SHT_NOBITS,
  SHT_NULL,
  SHT_PROGBITS,
  SHT_STRTAB,
  SHT_SYMTAB,
  STB_GLOBAL,
  STB_LOCAL,
  STB_WEAK,
  STT_NOTYPE,
  buildStringTable,
  elfIdent,
  sectionHeader,
  symEntry,
} from '#elf';
import { alignUp } from '#utils/align';
import { bytes16, bytes32, bytes64BigInt, toBufferSize } from '#utils/bytes';

const ET_EXEC = 2;

// Program header types.
const PT_LOAD = 1;
const PT_GNU_STACK = 0x6474e551;

// Program header flags.
const PF_X = 1;
const PF_W = 2;
const PF_R = 4;

const ELF64_PHDR_SIZE = 56;

// Default page size for RISC-V.
const PAGE_SIZE = 0x1000;

/** Check if a section name is a .text section or .text.* subsection. */
const isTextSection = (name: string): boolean => name === '.text' || name.startsWith('.text.');

/** Check if a section name is a .rodata section or .rodata.* subsection. */
const isRodataSection = (name: string): boolean =>
  name === '.rodata' || name.startsWith('.rodata.');

/** Check if a section name is a .bss section or .bss.* subsection. */
const isBssSection = (name: string): boolean => name === '.bss' || name.startsWith('.bss.');

/** An output section in the ELF file. */
type OutputSection = Readonly<{
  name: string;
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

/** A program header entry. */
type ProgramHeader = Readonly<{
  type: number;
  flags: number;
  offset: bigint;
  vaddr: bigint;
  paddr: bigint;
  filesz: bigint;
  memsz: bigint;
  align: bigint;
}>;

/** A symbol table entry for the output. */
type OutputSymbol = Readonly<{
  name: string;
  value: bigint;
  size: bigint;
  info: number;
  shndx: number;
}>;

/**
 * Build the 64-byte ELF64 ET_EXEC header.
 *
 * @param entry - Entry point virtual address.
 * @param phoff - File offset of the program header table.
 * @param shoff - File offset of the section header table.
 * @param phnum - Number of program headers.
 * @param shnum - Number of section headers.
 * @param shstrndx - Section header string table index.
 * @param flags - e_flags value.
 * @returns The ELF header bytes.
 */
const elfHeader = (
  entry: bigint,
  phoff: number,
  shoff: number,
  phnum: number,
  shnum: number,
  shstrndx: number,
  flags: number
): Uint8Array => {
  const buf = new Uint8Array(ELF64_EHDR_SIZE);
  buf.set(elfIdent(), 0);
  buf.set(bytes16(ET_EXEC), 16);
  buf.set(bytes16(EM_RISCV), 18);
  buf.set(bytes32(EV_CURRENT), 20);
  buf.set(bytes64BigInt(entry), 24);
  buf.set(bytes64BigInt(BigInt(phoff)), 32);
  buf.set(bytes64BigInt(BigInt(shoff)), 40);
  buf.set(bytes32(flags), 48);
  buf.set(bytes16(ELF64_EHDR_SIZE), 52);
  buf.set(bytes16(ELF64_PHDR_SIZE), 54);
  buf.set(bytes16(phnum), 56);
  buf.set(bytes16(ELF64_SHDR_SIZE), 58);
  buf.set(bytes16(shnum), 60);
  buf.set(bytes16(shstrndx), 62);
  return buf;
};

/**
 * Build a 56-byte ELF64 program header.
 *
 * @param ph - Program header fields.
 * @returns The program header bytes.
 */
const programHeader = (ph: ProgramHeader): Uint8Array => {
  const buf = new Uint8Array(ELF64_PHDR_SIZE);
  buf.set(bytes32(ph.type), 0);
  buf.set(bytes32(ph.flags), 4);
  buf.set(bytes64BigInt(ph.offset), 8);
  buf.set(bytes64BigInt(ph.vaddr), 16);
  buf.set(bytes64BigInt(ph.paddr), 24);
  buf.set(bytes64BigInt(ph.filesz), 32);
  buf.set(bytes64BigInt(ph.memsz), 40);
  buf.set(bytes64BigInt(ph.align), 48);
  return buf;
};

/** The complete ELF64 ET_EXEC output. */
type ElfExecOutput = Readonly<{
  /** The complete ELF file bytes. */
  bytes: Uint8Array;
  /** Entry point address. */
  entry: bigint;
  /** Number of program headers. */
  phnum: number;
  /** Number of section headers. */
  shnum: number;
}>;

/**
 * Build the ELF64 ET_EXEC output from placement and symbol information.
 *
 * Layout:
 * 1. ELF header (64 bytes)
 * 2. Program headers (56 bytes each): PT_LOAD (RX) + PT_LOAD (RW) + PT_GNU_STACK
 * 3. .text section bytes
 * 4. .rodata section bytes (if present)
 * 5. .data section bytes (if present)
 * 6. .symtab
 * 7. .strtab
 * 8. .shstrtab
 * 9. Section header table
 *
 * .bss is SHT_NOBITS: it contributes to p_memsz but has no file bytes.
 *
 * @param placements - Section placement with VMAs and sizes.
 * @param sectionBytes - Patched section data (from relocation).
 * @param symbols - Resolved symbol table.
 * @param entry - Entry point address.
 * @param flags - ELF e_flags value.
 * @returns The complete ELF output.
 */
export const writeExec = (
  placements: readonly SectionPlacement[],
  sectionBytes: ReadonlyMap<string, Uint8Array>,
  symbols: ReadonlyMap<string, ResolvedSymbol>,
  entry: bigint,
  flags: number
): ElfExecOutput => {
  // Separate sections into text-segment (RX) and data-segment (RW) groups.
  const textSections: SectionPlacement[] = [];
  const rodataSections: SectionPlacement[] = [];
  const dataSections: SectionPlacement[] = [];
  const bssSections: SectionPlacement[] = [];

  for (const p of placements) {
    if ((p.flags & BigInt(SHF_EXECINSTR)) !== 0n || isTextSection(p.outputName)) {
      textSections.push(p);
    } else if (isRodataSection(p.outputName)) {
      rodataSections.push(p);
    } else if (p.noBits || isBssSection(p.outputName)) {
      bssSections.push(p);
    } else if ((p.flags & BigInt(SHF_WRITE)) !== 0n) {
      dataSections.push(p);
    } else {
      // Read-only custom sections go with the text segment (e.g. read-only data).
      rodataSections.push(p);
    }
  }

  // Count program headers: 2 PT_LOAD + 1 PT_GNU_STACK.
  const phnum = 3;
  const phoff = ELF64_EHDR_SIZE;
  let fileOffset = phoff + phnum * ELF64_PHDR_SIZE;

  // Compute text segment extent.
  const textStart = textSections.length > 0 ? textSections[0]!.address : entry;
  let textEnd = textStart;
  for (const p of [...textSections, ...rodataSections]) {
    const end = p.address + p.size;
    if (end > textEnd) textEnd = end;
  }
  const textMemSize = textEnd - textStart;
  const textFileSize = toBufferSize(textMemSize, 'text segment size');

  // Compute data segment extent.
  const allDataSections = [...dataSections, ...bssSections];
  let dataStart = 0n;
  let dataEnd = 0n;
  if (allDataSections.length > 0) {
    dataStart = allDataSections[0]!.address;
    dataEnd = dataStart;
    for (const p of allDataSections) {
      const end = p.address + p.size;
      if (end > dataEnd) dataEnd = end;
    }
  }
  const dataFileSize = dataSections.reduce(
    (sum, p) => sum + toBufferSize(p.size, 'data section size'),
    0
  );
  const dataMemSize = dataEnd > 0n ? dataEnd - dataStart : 0n;

  // Build program headers.
  const programHeaders: ProgramHeader[] = [
    {
      type: PT_LOAD,
      flags: PF_R | PF_X,
      offset: 0n,
      vaddr: textStart,
      paddr: textStart,
      filesz: BigInt(textFileSize + ELF64_EHDR_SIZE + phnum * ELF64_PHDR_SIZE),
      memsz: textMemSize + BigInt(ELF64_EHDR_SIZE + phnum * ELF64_PHDR_SIZE),
      align: BigInt(PAGE_SIZE),
    },
    {
      type: PT_LOAD,
      flags: PF_R | PF_W,
      offset: 0n, // Will be set below.
      vaddr: dataStart,
      paddr: dataStart,
      filesz: BigInt(dataFileSize),
      memsz: dataMemSize,
      align: BigInt(PAGE_SIZE),
    },
    {
      type: PT_GNU_STACK,
      flags: PF_R | PF_W,
      offset: 0n,
      vaddr: 0n,
      paddr: 0n,
      filesz: 0n,
      memsz: 0n,
      align: 16n,
    },
  ];

  // Build output sections list and compute file offsets.
  const outputSections: OutputSection[] = [];
  const sectionDataMap = new Map<string, Uint8Array>();

  // Section 0: NULL.
  outputSections.push({
    name: '',
    type: SHT_NULL,
    flags: 0n,
    addr: 0n,
    offset: 0n,
    size: 0n,
    link: 0,
    info: 0,
    addralign: 0n,
    entsize: 0n,
  });

  // Content sections: .text, .rodata, .data, .bss, then custom.
  const contentPlacements = [...textSections, ...rodataSections, ...dataSections, ...bssSections];

  for (const p of contentPlacements) {
    const isNoBits = p.noBits;
    let sectionFlags = p.flags;
    // Every allocated output section is SHF_ALLOC even if the input flags omitted it.
    sectionFlags |= BigInt(SHF_ALLOC);

    const data = sectionBytes.get(p.outputName) ?? new Uint8Array(0);
    const sectionType = isNoBits ? SHT_NOBITS : SHT_PROGBITS;

    if (!isNoBits) {
      fileOffset = alignUp(fileOffset, toBufferSize(p.alignment, 'section alignment'));
      sectionDataMap.set(p.outputName, data);
    }

    outputSections.push({
      name: p.outputName,
      type: sectionType,
      flags: sectionFlags,
      addr: p.address,
      offset: isNoBits ? 0n : BigInt(fileOffset),
      size: p.size,
      link: 0,
      info: 0,
      addralign: p.alignment,
      entsize: 0n,
    });

    if (!isNoBits) fileOffset += toBufferSize(p.size, 'section size');
  }

  // Set the data segment file offset.
  if (dataSections.length > 0) {
    const firstDataSection = outputSections.find((s) => s.name === dataSections[0]!.outputName);
    if (firstDataSection !== undefined) {
      programHeaders[1] = {
        ...programHeaders[1]!,
        offset: firstDataSection.offset,
      };
    }
  }

  // Build symbol table.
  const outputSymbols: OutputSymbol[] = [];

  // Null symbol.
  outputSymbols.push({ name: '', value: 0n, size: 0n, info: 0, shndx: SHN_UNDEF });

  // Local symbols first, then globals.
  const localSymbols: OutputSymbol[] = [];
  const globalSymbols: OutputSymbol[] = [];

  for (const [, sym] of symbols) {
    const binding = sym.global ? (sym.weak ? STB_WEAK : STB_GLOBAL) : STB_LOCAL;
    const info = (binding << 4) | STT_NOTYPE;

    // Determine section index.
    let shndx = SHN_ABS;
    if (sym.address === 0n && !sym.global) {
      shndx = SHN_UNDEF;
    } else {
      // Find the section containing this symbol's address.
      for (let i = 0; i < contentPlacements.length; i++) {
        const p = contentPlacements[i]!;
        if (sym.address >= p.address && sym.address < p.address + p.size) {
          shndx = i + 1; // +1 for the NULL section.
          break;
        }
      }
    }

    const outSym: OutputSymbol = {
      name: sym.name,
      value: sym.address,
      size: 0n,
      info,
      shndx,
    };

    if (binding === STB_LOCAL) {
      localSymbols.push(outSym);
    } else {
      globalSymbols.push(outSym);
    }
  }

  localSymbols.sort((a, b) => a.name.localeCompare(b.name));
  globalSymbols.sort((a, b) => a.name.localeCompare(b.name));

  outputSymbols.push(...localSymbols);
  const firstGlobalIndex = outputSymbols.length;
  outputSymbols.push(...globalSymbols);

  // Build .strtab.
  const strNames = outputSymbols.map((s) => s.name);
  const strResult = buildStringTable(strNames);

  // Build .symtab data.
  const symtabData = new Uint8Array(outputSymbols.length * ELF64_SYMTAB_ENTSIZE);
  for (let i = 0; i < outputSymbols.length; i++) {
    const sym = outputSymbols[i]!;
    const nameOff = strResult.offsets.get(sym.name) ?? 0;
    symtabData.set(
      symEntry({
        nameOffset: nameOff,
        value: sym.value,
        size: sym.size,
        info: sym.info,
        shndx: sym.shndx,
      }),
      i * ELF64_SYMTAB_ENTSIZE
    );
  }

  // Section indices for metadata sections.
  const symtabIndex = outputSections.length;
  const strtabIndex = symtabIndex + 1;
  const shstrtabIndex = strtabIndex + 1;

  // .symtab section.
  fileOffset = alignUp(fileOffset, 8);
  outputSections.push({
    name: '.symtab',
    type: SHT_SYMTAB,
    flags: 0n,
    addr: 0n,
    offset: BigInt(fileOffset),
    size: BigInt(symtabData.length),
    link: strtabIndex,
    info: firstGlobalIndex,
    addralign: 8n,
    entsize: BigInt(ELF64_SYMTAB_ENTSIZE),
  });
  fileOffset += symtabData.length;

  // .strtab section.
  outputSections.push({
    name: '.strtab',
    type: SHT_STRTAB,
    flags: 0n,
    addr: 0n,
    offset: BigInt(fileOffset),
    size: BigInt(strResult.table.length),
    link: 0,
    info: 0,
    addralign: 1n,
    entsize: 0n,
  });
  fileOffset += strResult.table.length;

  // .shstrtab section.
  const allSectionNames = outputSections.map((s) => s.name);
  allSectionNames.push('.shstrtab');
  const shstrResult = buildStringTable(allSectionNames);

  outputSections.push({
    name: '.shstrtab',
    type: SHT_STRTAB,
    flags: 0n,
    addr: 0n,
    offset: BigInt(fileOffset),
    size: BigInt(shstrResult.table.length),
    link: 0,
    info: 0,
    addralign: 1n,
    entsize: 0n,
  });
  fileOffset += shstrResult.table.length;

  // Section header table offset.
  const shoff = alignUp(fileOffset, 8);
  const shnum = outputSections.length;

  // Build section header table.
  const shdrTable = new Uint8Array(shnum * ELF64_SHDR_SIZE);
  for (let i = 0; i < shnum; i++) {
    const section = outputSections[i]!;
    const nameOff = shstrResult.offsets.get(section.name) ?? 0;
    shdrTable.set(sectionHeader({ ...section, nameOffset: nameOff }), i * ELF64_SHDR_SIZE);
  }

  // Build ELF header.
  const ehdr = elfHeader(entry, phoff, shoff, phnum, shnum, shstrtabIndex, flags);

  // Build program header table.
  const phdrTable = new Uint8Array(phnum * ELF64_PHDR_SIZE);
  for (let i = 0; i < phnum; i++) {
    phdrTable.set(programHeader(programHeaders[i]!), i * ELF64_PHDR_SIZE);
  }

  // Assemble the complete file.
  const totalSize = shoff + shdrTable.length;
  const file = new Uint8Array(totalSize);
  let pos = 0;

  // ELF header.
  file.set(ehdr, pos);
  pos += ehdr.length;

  // Program headers.
  file.set(phdrTable, pos);
  pos += phdrTable.length;

  // Content sections.
  for (const section of outputSections) {
    if (section.type === SHT_NULL || section.type === SHT_NOBITS) continue;
    if (section.name === '.symtab' || section.name === '.strtab' || section.name === '.shstrtab')
      continue;

    const data = sectionDataMap.get(section.name);
    if (data === undefined) continue;

    // Pad to section offset.
    while (pos < section.offset) {
      file[pos] = 0;
      pos++;
    }
    file.set(data, pos);
    pos += data.length;
  }

  // .symtab.
  const symtabSection = outputSections[symtabIndex]!;
  while (pos < symtabSection.offset) {
    file[pos] = 0;
    pos++;
  }
  file.set(symtabData, pos);
  pos += symtabData.length;

  // .strtab.
  file.set(strResult.table, pos);
  pos += strResult.table.length;

  // .shstrtab.
  file.set(shstrResult.table, pos);
  pos += shstrResult.table.length;

  // Section header table.
  while (pos < shoff) {
    file[pos] = 0;
    pos++;
  }
  file.set(shdrTable, pos);

  return { bytes: file, entry, phnum, shnum };
};
