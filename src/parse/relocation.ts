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
