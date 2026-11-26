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

// Thin driver over the streaming layout pass.  `summarizeLayout`
// consumes `layout()` once and folds the emitted `Placed` records into the
// symbol-table shape consumed by the ELF writer.  It never recomputes
// addresses, sizes, relocations, or compressed flags; it only accumulates what
// layout emits.

// Labels are case-sensitive; mnemonics are case-insensitive.
//
// The returned ReadonlyMap is type-level read-only only; an explicit cast back
// to Map can still mutate it at runtime.

import { SECTION_DEFAULTS, SECTION_NAMES } from '#layout/layout';
import layout from '#layout/layout';
import { parseIntegerLiteral, parseSymbolDefinition } from '#parse';
import type { RelocationSpec } from '#relocations';
import { safeInteger } from '#utils/integer';

/**
 * A reference to a symbol from an instruction line that has not yet been
 * resolved to an address or constant.
 */
export type SymbolReference = Readonly<{
  symbol: string;
  line: number;
}>;

/**
 * One symbol known to the object file: its address, containing section, and
 * binding.  A `null` section marks an absolute symbol defined through
 * `--defsym`, which has no containing section.
 */
export type SymbolInfo = Readonly<{
  address: number;
  section: string | null;
  global: boolean;
}>;

export type SectionState = Readonly<{
  name: string;
  size: number;
  alignment: number;
  /** Relocations targeting this section; empty when the section has none. */
  relocations: readonly RelocationSpec[];
}>;

/**
 * The result of the layout pass: the resolved label map, collected symbol
 * references, compressed flag, and per-section states.  Relocations are
 * derived during layout from the encoder signature and carried on each
 * section's state.
 *
 * `symbols` holds labels defined by the source only; `--defsym` definitions
 * are merged in by the caller.  `globalLabels` is the raw set of `.globl`
 * declarations, which may name symbols the source never defines.
 */
export type LayoutSummary = Readonly<{
  symbols: ReadonlyMap<string, SymbolInfo>;
  references: readonly SymbolReference[];
  hasCompressed: boolean;
  globalLabels: ReadonlySet<string>;
  sections: ReadonlyMap<string, SectionState>;
}>;

/**
 * Parse `symbol=value` definitions into a resolved symbol map.
 *
 * @param definitions - Raw definitions supplied through `defsym`.
 * @returns A map from symbol names to nonnegative safe integers.
 * @throws Error if a definition is malformed or its value is invalid.
 */
export const definedSymbols = (
  definitions: readonly string[] | undefined
): Map<string, SymbolInfo> => {
  const symbols = new Map<string, SymbolInfo>();
  for (const definition of definitions ?? []) {
    const parsed = parseSymbolDefinition(definition);
    if (parsed === null) throw new Error(`--defsym expects symbol=value, got "${definition}"`);
    const value = parseIntegerLiteral(parsed.valueText);
    if (value === null) {
      throw new Error(`--defsym value for "${parsed.symbol}" must be an integer`);
    }
    symbols.set(parsed.symbol, {
      address: safeInteger(value, `Value of ${parsed.symbol}`),
      section: null,
      global: true,
    });
  }
  return symbols;
};

/**
 * Reject a start address that is not a nonnegative safe integer.
 *
 * @param startAddress - Address assigned to the first instruction.
 * @throws Error if `startAddress` is negative, fractional, or outside the safe range.
 */
const assertStartAddress = (startAddress: number): void => {
  if (!Number.isSafeInteger(startAddress) || startAddress < 0) {
    throw new Error(`startAddress must be a nonnegative safe integer, got ${startAddress}`);
  }
};

/** Accumulated state folded out of the `Placed` records emitted by `layout`. */
type FoldState = {
  symbols: Map<string, number>;
  labelSections: Map<string, string>;
  globalLabels: Set<string>;
  references: SymbolReference[];
  sectionRelocations: Map<string, RelocationSpec[]>;
  sectionSizes: Map<string, number>;
  sectionAlignments: Map<string, number>;
  seenSections: Set<string>;
  hasCompressed: boolean;
};

/**
 * Whether a section belongs in the output: entered sections, non-empty
 * sections, and `.text` (always present) are included.
 *
 * @param state - Accumulated fold state.
 * @param section - Section name to test.
 * @param size - Accumulated section size in bytes.
 * @returns True if the section should appear in sectionStates.
 */
const shouldIncludeSection = (state: FoldState, section: string, size: number): boolean =>
  state.seenSections.has(section) || size > 0 || section === '.text';

/**
 * Resolve a section's output alignment, raising `.text` to 2-byte alignment
 * when compressed instructions or 2-byte padding are present.
 *
 * @param state - Accumulated fold state.
 * @param section - Section name.
 * @param hasCompressed - Whether any compressed instruction or padding occurred.
 * @returns The section alignment in bytes.
 */
const sectionAlignment = (state: FoldState, section: string, hasCompressed: boolean): number => {
  const alignment = state.sectionAlignments.get(section)!;
  if (section !== '.text') return alignment;
  return hasCompressed ? Math.max(alignment, 2) : alignment;
};

/**
 * Build the per-section state map from folded sizes, alignments, and
 * relocations.
 *
 * @param state - Accumulated fold state.
 * @param hasCompressed - Whether any compressed instruction or padding occurred.
 * @returns Per-section states keyed by section name.
 */
const buildSections = (state: FoldState, hasCompressed: boolean): Map<string, SectionState> => {
  const sections = new Map<string, SectionState>();
  for (const section of SECTION_NAMES) {
    const size = state.sectionSizes.get(section)!;
    // Skip sections that were never entered and have no size, except .text which is always present.
    if (!shouldIncludeSection(state, section, size)) continue;
    sections.set(section, {
      name: section,
      size,
      alignment: sectionAlignment(state, section, hasCompressed),
      relocations: state.sectionRelocations.get(section) ?? [],
    });
  }

  // .text is always present, even for empty source.
  if (!sections.has('.text')) {
    sections.set('.text', {
      name: '.text',
      size: 0,
      alignment: hasCompressed ? 2 : 4,
      relocations: state.sectionRelocations.get('.text') ?? [],
    });
  }
  return sections;
};

/**
 * Build a label-to-byte-address symbol table from one stream of source lines,
 * additionally collecting every operand text that is not a register name or
 * integer literal into the `references` array.
 *
 * @param lines - Source lines in assembly order.
 * @param startAddress - Address assigned to the first instruction.
 * @param allowedExtensions - The -march restriction to enforce, or undefined
 * for unrestricted mode.
 * @returns The resolved symbol table and the collected symbol references.
 */
export const summarizeLayout = async (
  lines: AsyncIterable<string>,
  startAddress = 0,
  allowedExtensions?: { readonly set: ReadonlySet<string>; readonly isa: string }
): Promise<LayoutSummary> => {
  assertStartAddress(startAddress);

  const state: FoldState = {
    symbols: new Map<string, number>(),
    labelSections: new Map<string, string>(),
    globalLabels: new Set<string>(),
    references: [],
    sectionRelocations: new Map(SECTION_NAMES.map((name) => [name, []])),
    sectionSizes: new Map(SECTION_NAMES.map((name) => [name, 0])),
    sectionAlignments: new Map(SECTION_DEFAULTS.map(({ name, alignment }) => [name, alignment])),
    seenSections: new Set<string>(['.text']),
    hasCompressed: false,
  };

  for await (const placed of layout(lines, startAddress, allowedExtensions)) {
    if (placed.kind === 'label') {
      state.symbols.set(placed.name, placed.address);
      state.labelSections.set(placed.name, placed.section);
      continue;
    }
    if (placed.kind === 'global') {
      state.globalLabels.add(placed.name);
      continue;
    }
    if (placed.kind === 'section') {
      state.seenSections.add(placed.name);
      continue;
    }

    // Directives and instructions both occupy bytes in their section.
    const { section } = placed;
    state.sectionSizes.set(section, state.sectionSizes.get(section)! + placed.size);
    state.sectionRelocations.get(section)!.push(...placed.relocations);
    if (placed.compressed) state.hasCompressed = true;

    if (placed.kind === 'directive') {
      // A directive's relocations name the symbols its data refers to.
      for (const relocation of placed.relocations) {
        state.references.push({ symbol: relocation.symbolName, line: placed.line });
      }
      if (placed.alignment !== null) {
        const current = state.sectionAlignments.get(section)!;
        if (placed.alignment > current) state.sectionAlignments.set(section, placed.alignment);
      }
      continue;
    }

    for (const symbol of placed.references) {
      state.references.push({ symbol, line: placed.line });
    }
  }

  const { hasCompressed } = state;

  // Join the per-label address, section, and binding into one record per name.
  const symbols = new Map<string, SymbolInfo>();
  for (const [name, address] of state.symbols) {
    symbols.set(name, {
      address,
      section: state.labelSections.get(name)!,
      global: state.globalLabels.has(name),
    });
  }

  return {
    symbols,
    references: state.references,
    hasCompressed,
    globalLabels: state.globalLabels,
    sections: buildSections(state, hasCompressed),
  };
};
