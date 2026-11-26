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

// The layout package: pass 1 of the assembler.  `layout` streams `Placed`
// records from the source, `instruction-analysis` derives per-instruction
// lengths, references, and relocations, and `summarizeLayout` folds the stream
// into the `LayoutSummary` consumed by `encode` and `computeElfParts`.
//
// `SECTION_DEFAULTS` and `SECTION_NAMES` describe the assembler's section
// model, which the ELF writer needs to place sections.

export { default as layout } from '#layout/layout';
export { SECTION_DEFAULTS, SECTION_NAMES } from '#layout/layout';
export type { Placed } from '#layout/layout';
export { definedSymbols, summarizeLayout } from '#layout/layout-summary';
export type {
  LayoutSummary,
  SectionState,
  SymbolInfo,
  SymbolReference,
} from '#layout/layout-summary';
