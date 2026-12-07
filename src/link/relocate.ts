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

/* oxlint-disable complexity -- Relocation application is inherently a large switch over relocation types. */

// Apply R_RISCV_* relocations to section bytes.  Each input section's bytes
// are copied into the output section at the placement offset, then every
// relocation patches the appropriate field using the resolved symbol value S
// and the addend A.
//
// P = VMA of the relocated field (output section address + input offset +
//     relocation offset within the input section).
//
// PCREL_LO12_I/S require pairing: the LO12's symbol is the address of the
// PCREL_HI20 instruction (a label at the auipc).  The linker looks up the
// HI20 at that address and uses the HI20's symbol/addend to compute S+A-P.

import type { InputObject, InputSection, InputSymbol } from '#link/elf';
import type { InputRelocation } from '#relocation';
import type { ResolvedSymbol } from '#link/resolve-symbols';
import type { SectionPlacement } from '#link/placement';
import { SHN_ABS, STB_LOCAL } from '#elf';
import { readUint32, toBufferSize, writeInteger } from '#utils/bytes';

import {
  R_RISCV_32,
  R_RISCV_64,
  R_RISCV_PCREL_HI20,
  R_RISCV_PCREL_LO12_I,
  R_RISCV_PCREL_LO12_S,
  R_RISCV_HI20,
  R_RISCV_LO12_I,
  R_RISCV_LO12_S,
} from '#relocation';

// R_RISCV_BRANCH and R_RISCV_JAL are not exported from #relocation.
const R_RISCV_BRANCH = 16;
const R_RISCV_JAL = 17;

/** A relocation paired with its resolved context. */
type ResolvedRelocation = Readonly<{
  /** The original relocation record. */
  relocation: InputRelocation;
  /** VMA of the relocated field (P). */
  place: bigint;
  /** Resolved symbol value (S). */
  symbolValue: bigint;
  /** Addend (A). */
  addend: bigint;
}>;

/**
 * Resolve the value (S) of a relocation's symbol.
 *
 * Globals come from the cross-object symbol table, which also applies weak and
 * strong precedence. Locals are deliberately absent from that table (they are
 * not exported), so their address is derived from the placed input section plus
 * the symbol's section-relative value. Resolving locals by name instead would
 * be wrong: two objects may define the same local name.
 *
 * @param object - Object that owns the symbol.
 * @param symbol - Symbol referenced by the relocation.
 * @param symbols - Resolved cross-object symbol table.
 * @param inputAddresses - Object name to section name to placed VMA.
 * @returns The symbol's address, or 0 for an unresolvable symbol.
 */
const resolveSymbolValue = (
  object: InputObject,
  symbol: InputSymbol,
  symbols: ReadonlyMap<string, ResolvedSymbol>,
  inputAddresses: ReadonlyMap<string, ReadonlyMap<string, bigint>>
): bigint => {
  const resolved = symbols.get(symbol.name);
  if (symbol.binding !== STB_LOCAL && resolved !== undefined) return resolved.address;
  if (symbol.sectionIndex === SHN_ABS) return symbol.value;
  if (symbol.sectionName !== null) {
    const sectionAddress = inputAddresses.get(object.name)?.get(symbol.sectionName);
    if (sectionAddress !== undefined) return sectionAddress + symbol.value;
  }
  return resolved?.address ?? 0n;
};

/**
 * Find the HI20 relocation that a PCREL_LO12 references.
 *
 * The LO12's symbol points at the label of the auipc instruction (the HI20).
 * We look up the HI20 by its VMA in the pre-built index.
 *
 * @param lo12SymbolValue - The resolved value of the LO12's symbol (address of the HI20 instruction).
 * @param hi20ByPlace - Index of PCREL_HI20 relocations by their VMA.
 * @returns The matching HI20 relocation, or undefined if not found.
 */
const findPairedHi20 = (
  lo12SymbolValue: bigint,
  hi20ByPlace: ReadonlyMap<bigint, ResolvedRelocation>
): ResolvedRelocation | undefined => hi20ByPlace.get(lo12SymbolValue);

/**
 * Apply a single relocation to a byte buffer.
 *
 * @param buffer - The output section bytes to patch.
 * @param fileOffset - Byte offset within `buffer` where the field starts.
 * @param reloc - The relocation type.
 * @param value - The computed relocation value (S+A or S+A-P).
 */
const applyRelocation = (
  buffer: Uint8Array,
  fileOffset: number,
  type: number,
  value: bigint
): void => {
  switch (type) {
    case R_RISCV_32: {
      writeInteger(buffer, fileOffset, BigInt.asUintN(32, value), 4);
      break;
    }
    case R_RISCV_64: {
      writeInteger(buffer, fileOffset, value, 8);
      break;
    }
    case R_RISCV_BRANCH: {
      // B-type immediate: imm[12|10:5] at bits [31|30:25], imm[4:1|11] at bits [11:8|7]
      const delta = value;
      if (delta < -4096n || delta > 4095n || (delta & 1n) !== 0n) {
        throw new Error(`R_RISCV_BRANCH target out of range: ${delta}`);
      }
      const imm = Number(BigInt.asUintN(32, delta));
      const insn = readUint32(buffer, fileOffset);
      const patched =
        (insn & 0x01ff_f07f) |
        (((imm >>> 12) & 1) << 31) |
        (((imm >>> 5) & 0x3f) << 25) |
        (((imm >>> 1) & 0xf) << 8) |
        (((imm >>> 11) & 1) << 7);
      writeInteger(buffer, fileOffset, BigInt(patched), 4);
      break;
    }
    case R_RISCV_JAL: {
      // J-type immediate: imm[20|10:1|11|19:12] at bits [31|30:21|20|19:12]
      const delta = value;
      if (delta < -1_048_576n || delta > 1_048_575n || (delta & 1n) !== 0n) {
        throw new Error(`R_RISCV_JAL target out of range: ${delta}`);
      }
      const imm = Number(BigInt.asUintN(32, delta));
      const insn = readUint32(buffer, fileOffset);
      const patched =
        (insn & 0x0000_0fff) |
        (((imm >>> 20) & 1) << 31) |
        (((imm >>> 1) & 0x3ff) << 21) |
        (((imm >>> 11) & 1) << 20) |
        (((imm >>> 12) & 0xff) << 12);
      writeInteger(buffer, fileOffset, BigInt(patched), 4);
      break;
    }
    case R_RISCV_HI20:
    case R_RISCV_PCREL_HI20: {
      // U-type: imm[31:12] at bits [31:12]
      const adjusted = type === R_RISCV_HI20 ? value + 0x800n : value;
      const hi20 = Number((adjusted >> 12n) & 0xf_ffffn);
      const insn = readUint32(buffer, fileOffset);
      const patched = (insn & 0x0000_0fff) | (hi20 << 12);
      writeInteger(buffer, fileOffset, BigInt(patched), 4);
      break;
    }
    case R_RISCV_LO12_I:
    case R_RISCV_PCREL_LO12_I: {
      // I-type: imm[11:0] at bits [31:20]
      const lo12 = Number(value & 0xfffn);
      const insn = readUint32(buffer, fileOffset);
      const patched = (insn & 0x000f_ffff) | (lo12 << 20);
      writeInteger(buffer, fileOffset, BigInt(patched), 4);
      break;
    }
    case R_RISCV_LO12_S:
    case R_RISCV_PCREL_LO12_S: {
      // S-type: imm[11:5] at bits [31:25], imm[4:0] at bits [11:7]
      const lo12 = Number(value & 0xfffn);
      const insn = readUint32(buffer, fileOffset);
      const patched = (insn & 0x01ff_f07f) | (((lo12 >>> 5) & 0x7f) << 25) | ((lo12 & 0x1f) << 7);
      writeInteger(buffer, fileOffset, BigInt(patched), 4);
      break;
    }
    default:
      throw new Error(`Unsupported relocation type: ${type}`);
  }
};

/**
 * Apply all relocations to the output section bytes.
 *
 * For each output section, the input section bytes are copied at their
 * placement offsets, then every relocation patches the appropriate field.
 *
 * @param objects - All input objects.
 * @param placements - Section placement with per-object offsets.
 * @param symbols - Resolved symbol table.
 * @returns Map from output section name to patched bytes.
 */
const relocate = (
  objects: readonly InputObject[],
  placements: readonly SectionPlacement[],
  symbols: ReadonlyMap<string, ResolvedSymbol>
): ReadonlyMap<string, Uint8Array> => {
  // Build per-object lookup: objectName → InputObject
  const objectMap = new Map<string, InputObject>();
  for (const obj of objects) objectMap.set(obj.name, obj);

  // Build section index: objectName → sectionName → InputSection
  const sectionIndex = new Map<string, Map<string, InputSection>>();
  for (const obj of objects) {
    const secMap = new Map<string, InputSection>();
    for (const section of obj.sections) {
      secMap.set(section.name, section);
    }
    sectionIndex.set(obj.name, secMap);
  }

  // Placed address of every input section, so local symbols can be resolved
  // without exporting them through the cross-object symbol table.
  const inputAddresses = new Map<string, Map<string, bigint>>();
  for (const placement of placements) {
    for (const input of placement.inputs) {
      const bySection = inputAddresses.get(input.objectName) ?? new Map<string, bigint>();
      bySection.set(input.sectionName, placement.address + input.offset);
      inputAddresses.set(input.objectName, bySection);
    }
  }

  // Collect all relocations with resolved context for PCREL_LO12 pairing.
  const allRelocations: ResolvedRelocation[] = [];
  const hi20ByPlace = new Map<bigint, ResolvedRelocation>();
  const outputBuffers = new Map<string, Uint8Array>();

  for (const placement of placements) {
    // NOBITS output sections reserve memory but occupy no file space.  A
    // relocation into one would silently vanish, so reject it loudly.
    if (placement.noBits) {
      for (const input of placement.inputs) {
        const section = sectionIndex.get(input.objectName)?.get(input.sectionName);
        if (section !== undefined && section.relocations.length > 0) {
          throw new Error(
            `Relocation into NOBITS output section "${placement.outputName}" ` +
              `(input ${input.objectName}:${input.sectionName}) cannot be applied`
          );
        }
      }
      continue;
    }
    const buffer = new Uint8Array(toBufferSize(placement.size, 'output section size'));
    outputBuffers.set(placement.outputName, buffer);

    for (const input of placement.inputs) {
      const obj = objectMap.get(input.objectName);
      if (obj === undefined) continue;
      const secMap = sectionIndex.get(input.objectName);
      if (secMap === undefined) continue;
      const section = secMap.get(input.sectionName);
      if (section === undefined) continue;

      // Copy input section bytes into the output buffer.
      if (section.data.length > 0) {
        buffer.set(section.data, toBufferSize(input.offset, 'input section offset'));
      }

      // Collect relocations with resolved context.
      for (const reloc of section.relocations) {
        const sym = obj.symbols[reloc.symbolIndex];
        if (sym === undefined) continue;

        const symbolValue = resolveSymbolValue(obj, sym, symbols, inputAddresses);
        const place = placement.address + input.offset + reloc.offset;

        const relocWithContext: ResolvedRelocation = {
          relocation: reloc,
          place,
          symbolValue,
          addend: reloc.addend,
        };
        allRelocations.push(relocWithContext);

        if (reloc.type === R_RISCV_PCREL_HI20) {
          hi20ByPlace.set(place, relocWithContext);
        }
      }
    }
  }

  // Second pass: apply all relocations.
  for (const placement of placements) {
    if (placement.noBits) continue;
    const buffer = outputBuffers.get(placement.outputName)!;

    for (const input of placement.inputs) {
      const obj = objectMap.get(input.objectName);
      if (obj === undefined) continue;
      const secMap = sectionIndex.get(input.objectName);
      if (secMap === undefined) continue;
      const section = secMap.get(input.sectionName);
      if (section === undefined) continue;

      for (const reloc of section.relocations) {
        const sym = obj.symbols[reloc.symbolIndex];
        if (sym === undefined) continue;

        const symbolValue = resolveSymbolValue(obj, sym, symbols, inputAddresses);
        const place = placement.address + input.offset + reloc.offset;
        const fileOffset = toBufferSize(input.offset + reloc.offset, 'relocation offset');
        const width = reloc.type === R_RISCV_64 ? 8 : 4;
        if (
          reloc.offset < 0n ||
          reloc.offset + BigInt(width) > section.size ||
          fileOffset + width > buffer.byteLength
        ) {
          throw new Error(
            `Relocation at offset ${reloc.offset} in ${obj.name}:${section.name} ` +
              'extends beyond the section.'
          );
        }

        let value: bigint;
        switch (reloc.type) {
          case R_RISCV_32:
          case R_RISCV_64:
            value = symbolValue + reloc.addend;
            break;
          case R_RISCV_BRANCH:
          case R_RISCV_JAL:
            value = symbolValue + reloc.addend - place;
            break;
          case R_RISCV_HI20:
            value = symbolValue + reloc.addend;
            break;
          case R_RISCV_PCREL_HI20:
            value = symbolValue + reloc.addend - place;
            break;
          case R_RISCV_LO12_I:
          case R_RISCV_LO12_S:
            value = symbolValue + reloc.addend;
            break;
          case R_RISCV_PCREL_LO12_I:
          case R_RISCV_PCREL_LO12_S: {
            // Find the paired HI20 to get the real target.
            const hi20 = findPairedHi20(symbolValue, hi20ByPlace);
            if (hi20 === undefined) {
              throw new Error(
                `R_RISCV_PCREL_LO12: no matching PCREL_HI20 found for symbol "${sym.name}" ` +
                  `at address 0x${symbolValue.toString(16)}`
              );
            }
            // The LO12 value is the low 12 bits of (S_hi20 + A_hi20 - P_hi20).
            const hi20Value = hi20.symbolValue + hi20.addend - hi20.place;
            value = hi20Value;
            break;
          }
          default:
            throw new Error(`Unsupported relocation type ${reloc.type} in ${obj.name}`);
        }

        applyRelocation(buffer, fileOffset, reloc.type, value);
      }
    }
  }

  return outputBuffers;
};

export default relocate;
