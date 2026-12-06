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

// Linker-facing ET_REL object model shared by the decoder and downstream
// linker stages. Relocation entries live in the neutral #relocation module.

import type { InputRelocation } from '#relocation';

/** An ELF section read from an ET_REL object. */
export type InputSection = Readonly<{
  name: string;
  /** Section type from sh_type. */
  type: number;
  /** Section flags from sh_flags. */
  flags: bigint;
  /** Section alignment. */
  alignment: bigint;
  /** Section data bytes (empty for NOBITS). */
  data: Uint8Array;
  /** Section size (may differ from data.length for NOBITS). */
  size: bigint;
  /** Relocations targeting this section. */
  relocations: readonly InputRelocation[];
}>;

/** A symbol read from an ET_REL object. */
export type InputSymbol = Readonly<{
  name: string;
  /** Symbol value (section-relative address or absolute). */
  value: bigint;
  /** Symbol size. */
  size: bigint;
  /** Binding (STB_LOCAL=0, STB_GLOBAL=1, STB_WEAK=2). */
  binding: number;
  /** Type (STT_NOTYPE=0, etc). */
  type: number;
  /** Section header index (SHN_UNDEF=0, SHN_ABS=0xfff1, or section index). */
  sectionIndex: number;
  /** Section name this symbol is defined in, or null if undefined/absolute. */
  sectionName: string | null;
}>;

/** A parsed ET_REL object file. */
export type InputObject = Readonly<{
  /** File path or label for error messages. */
  name: string;
  /** Content sections (not .rela, .symtab, etc). */
  sections: readonly InputSection[];
  /** Symbol table entries. */
  symbols: readonly InputSymbol[];
  /** e_flags from the ELF header. */
  flags: number;
}>;
