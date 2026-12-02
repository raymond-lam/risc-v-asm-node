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

import type { InstructionStatement } from '#assemble/parse/instructions';
import type { SourceLocation } from '#assemble/source';
import type { RelocationSpec } from '#relocation';

/** One element of a data directive: a literal, or a symbol plus a constant offset. */
export type DataOperand =
  | Readonly<{ kind: 'number'; value: bigint }>
  | Readonly<{ kind: 'symbol'; name: string; offset: bigint }>;

/**
 * One assembly directive, with the semantics its operands imply extracted.
 *
 * Discriminate by the presence of unique payload properties: `section`,
 * `symbols`, `exponent`, `elementSize`, `strings`, and `size`.
 */

export type DirectiveStatement = {
  /** Lowercased directive name used as a stable identifier. */
  name: string;
} &
  // ".section NAME[, "FLAGS"[, @TYPE]]".
  (
    | Readonly<{ section: string; flags: string | null; sectionType: string | null }>
    // ".globl" / ".global" symbols to export with default visibility.
    | Readonly<{ symbols: readonly string[] }>
    // ".align" / ".p2align" alignment expressed as power-of-two exponent.
    | Readonly<{
        exponent: number;
        alignment: number;
        fill: number | null;
        maxSkip: number | null;
      }>
    // ".balign" alignment expressed directly in bytes.
    | Readonly<{ alignment: number; fill: number | null; maxSkip: number | null }>
    // Fixed-width data: ".byte", ".half", ".word", ".dword", etc.
    | Readonly<{ elementSize: number; operands: readonly DataOperand[] }>
    // NUL-terminated strings, already decoded from their source escapes.
    | Readonly<{ strings: readonly string[] }>
    // Reserved space (.zero / .space).
    | Readonly<{ size: number; fill: number | null }>
    // Section switches: ".text", ".data", ".rodata", ".bss". No payload beyond name.
    | Readonly<{ name: string }>
  );

/** Labels with no following statement to attach to. */
type LabelsStatement = Readonly<{ kind: null }>;

/**
 * One statement of assembly source: what it says, where it landed, and how much
 * space it takes.  A single forward walk produces these, because instruction and
 * data sizes depend only on the statement itself and the current cursor — never
 * on a symbol's value.
 */
export type Statement = Readonly<{
  /** Labels defined immediately before this statement. */
  labels: readonly string[];
  source: SourceLocation;
  /** Section the statement appears in. */
  section: string;
  /** Address of the statement's first byte. */
  address: number;
  /** Bytes occupied, including any alignment padding. */
  size: number;
  relocations: readonly RelocationSpec[];
  /** Whether any part of this statement is a compressed (2-byte) instruction. */
  compressed: boolean;
  /** Byte boundary an alignment directive requested, or 0 when none. */
  alignment: number;
}> &
  (InstructionStatement | DirectiveStatement | LabelsStatement);
