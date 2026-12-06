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

// Neutral relocation metadata (RISC-V psABI constants + relocation models).
// Imported by both #instructions and #parse; depends on nothing.

/** A relocation entry decoded from an ET_REL input object. */
export type InputRelocation = Readonly<{
  /** Byte offset within the section. */
  offset: bigint;
  /** R_RISCV_* relocation type. */
  type: number;
  /** Index into the object's symbol table. */
  symbolIndex: number;
  /** Addend. */
  addend: bigint;
}>;

/** Absolute 32-bit relocation for data directives. */
export const R_RISCV_32 = 1;

/** Absolute 64-bit relocation for data directives. */
export const R_RISCV_64 = 2;

/** Conditional branch to a symbol (used only by `ADDRESS_PART_RELOCATION`). */
const R_RISCV_BRANCH = 16;

/** Unconditional jump to a symbol (used only by `ADDRESS_PART_RELOCATION`). */
const R_RISCV_JAL = 17;

/** High PC-relative 20 bits in a U-type instruction. */
export const R_RISCV_PCREL_HI20 = 23;

/** Low PC-relative 12 bits in an I-type instruction. */
export const R_RISCV_PCREL_LO12_I = 24;

/** Low PC-relative 12 bits in an S-type instruction. */
export const R_RISCV_PCREL_LO12_S = 25;

/** High absolute 20 bits in a U-type instruction. */
export const R_RISCV_HI20 = 26;

/** Low absolute 12 bits in an I-type instruction. */
export const R_RISCV_LO12_I = 27;

/** Low absolute 12 bits in an S-type instruction. */
export const R_RISCV_LO12_S = 28;

/** Relocation type implied by a `%hi`/`%lo`/`%pcrel_*` operator.  The `_S` forms
 * apply to store-style address args, the `_I` forms to everything else. */
export const OPERATOR_RELOCATION: ReadonlyMap<
  string,
  { readonly address: number; readonly number: number }
> = new Map([
  ['hi', { address: R_RISCV_HI20, number: R_RISCV_HI20 }],
  ['pcrel_hi', { address: R_RISCV_PCREL_HI20, number: R_RISCV_PCREL_HI20 }],
  ['lo', { address: R_RISCV_LO12_S, number: R_RISCV_LO12_I }],
  ['pcrel_lo', { address: R_RISCV_PCREL_LO12_S, number: R_RISCV_PCREL_LO12_I }],
]);

/** Relocation type implied by an encoder argument's address part, when the
 * operand itself carries no operator. */
export const ADDRESS_PART_RELOCATION: ReadonlyMap<string, number> = new Map([
  ['branchOffsetHigh', R_RISCV_BRANCH],
  ['branchOffsetLow', R_RISCV_BRANCH],
  ['cBranchOffsetHigh', R_RISCV_BRANCH],
  ['cBranchOffsetLow', R_RISCV_BRANCH],
  ['jumpOffset', R_RISCV_JAL],
  ['offsetHigh', R_RISCV_LO12_S],
  ['offsetLow', R_RISCV_LO12_S],
  ['offset', R_RISCV_LO12_I],
]);

/**
 * A relocation recorded while parsing and placing one statement.  The ELF
 * writer resolves the symbol name to a symbol-table index when emitting ET_REL.
 */
export type RelocationSpec = Readonly<{
  /** Byte offset within the section containing the relocated field. */
  offset: number;
  /** Name of the section containing the relocated field. */
  section: string;
  /** Numeric R_RISCV_* relocation type. */
  type: number;
  /** Symbol whose value the linker must supply. */
  symbolName: string;
  /** Constant added to the symbol value. */
  addend: number;
}>;
