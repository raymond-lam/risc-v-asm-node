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

// Pass 1's aggregate: fold placed statements into the layout summary the ELF
// writer needs — resolved labels with their sections, the symbol references that
// must be relocated, per-section sizes, alignments, and relocation lists.
//
// Every statement arrives already positioned and sized, so this module performs
// no address arithmetic: it only accumulates.

/* oxlint-disable complexity -- summarizeLayout is a single fold; splitting it hides the
   invariant that every statement is visited exactly once. */

import { parseIntegerLiteral } from '#utils/integer';
import type { RelocationSpec } from '#parse';
import type { Statement } from '#parse';
import { safeInteger } from '#utils/integer';

/** The one section that always exists and holds executable code. */
export const TEXT_SECTION = '.text';

/** Conventional content sections, emitted in this order when the source creates them. */
export const SECTION_ORDER: readonly string[] = ['.text', '.data', '.rodata', '.bss'];

/**
 * Alignment a section defaults to before any directive raises it.
 *
 * @param name - Section name.
 * @returns 4 for `.text` (instruction alignment), 8 for anything else.
 */
export const sectionDefaultAlignment = (name: string): number => (name === TEXT_SECTION ? 4 : 8);

/**
 * One name the object knows about.  A name is either defined here — with an
 * address, and a containing section or none for an absolute symbol — or merely
 * referenced, in which case it has no address and becomes an undefined symbol.
 */
export type SymbolInfo = Readonly<{
  /** Address of the definition, or null when the name is only referenced. */
  address: number | null;
  /** Defining section; null for absolute (`--defsym`) and undefined names. */
  section: string | null;
  global: boolean;
}>;

/** Per-section state carried in the summary. */
export type SectionInfo = Readonly<{
  name: string;
  size: number;
  alignment: number;
  /** Relocations targeting this section; empty when the section has none. */
  relocations: readonly RelocationSpec[];
}>;

/**
 * The result of the layout pass.  `symbols` holds labels defined by the source
 * only; `--defsym` definitions are merged in by the caller.  `globalLabels` is
 * the raw set of `.globl` declarations, which may name symbols the source never
 * defines.
 */
export type LayoutSummary = Readonly<{
  symbols: ReadonlyMap<string, SymbolInfo>;
  hasCompressed: boolean;
  globalLabels: ReadonlySet<string>;
  sections: ReadonlyMap<string, SectionInfo>;
}>;

/**
 * Fold placed statements into the layout summary.
 *
 * @param statements - Placed statements in source order.
 * @param defsym - `symbol=value` definitions to add as absolute globals.
 * @returns The resolved symbols, references, and per-section state.
 * @throws Error if a definition is malformed, or names a source label.
 */
export const summarizeLayout = async (
  statements: AsyncIterable<Statement>,
  defsym: readonly string[] = []
): Promise<LayoutSummary> => {
  // Definitions are parsed up front so a malformed one fails before any work.
  const definitions = defsym.map(parseDefinition);

  const symbols = new Map<string, SymbolInfo>();
  const globals = new Set<string>();

  /** Record a name the source mentions, leaving it undefined for now. */
  const noteReference = (name: string): void => {
    if (!symbols.has(name)) symbols.set(name, { address: null, section: null, global: true });
  };

  // One accumulator per section, created as the walk enters each section.  Only
  // `.text` exists up front: it is emitted even when the source never names it.
  const sectionAccumulators = new Map<
    string,
    { size: number; alignment: number; relocations: RelocationSpec[]; present: boolean }
  >([
    [
      TEXT_SECTION,
      { size: 0, alignment: sectionDefaultAlignment(TEXT_SECTION), relocations: [], present: true },
    ],
  ]);

  let hasCompressed = false;

  for await (const statement of statements) {
    // Sections other than .text exist only once the source enters them.
    let accumulator = sectionAccumulators.get(statement.section);
    if (accumulator === undefined) {
      accumulator = {
        size: 0,
        alignment: sectionDefaultAlignment(statement.section),
        relocations: [],
        present: false,
      };
      sectionAccumulators.set(statement.section, accumulator);
    }
    accumulator.present = true;

    // Labels bind to the address of the statement they are attached to.
    for (const label of statement.labels) {
      symbols.set(label, {
        address: statement.address,
        section: statement.section,
        global: globals.has(label),
      });
    }

    if (
      statement.kind === 'directive' &&
      (statement.name === '.globl' || statement.name === '.global')
    ) {
      for (const name of statement.symbols) globals.add(name);
      continue;
    }

    accumulator.size += statement.size;
    accumulator.relocations.push(...statement.relocations);
    if (statement.compressed) hasCompressed = true;

    if (statement.kind === 'instruction') {
      // A mention is not a definition: undefined symbols are global.  Relocated
      // operands carry their symbol on the relocation, not the operand text.
      for (const symbol of statement.references) noteReference(symbol);
      for (const relocation of statement.relocations) noteReference(relocation.symbolName);
      continue;
    }
    if (statement.kind !== 'directive') continue;

    for (const relocation of statement.relocations) noteReference(relocation.symbolName);
    if (statement.alignment > accumulator.alignment) accumulator.alignment = statement.alignment;
  }

  // A .globl may follow the label it exports, so bind visibility afterwards.
  for (const name of globals) {
    const info = symbols.get(name);
    if (info !== undefined && !info.global) symbols.set(name, { ...info, global: true });
  }

  const sections = new Map<string, SectionInfo>();
  for (const [name, accumulator] of sectionAccumulators) {
    if (!accumulator.present) continue;
    const alignment =
      name === '.text' && hasCompressed
        ? Math.max(accumulator.alignment, 2)
        : accumulator.alignment;
    sections.set(name, {
      name,
      size: accumulator.size,
      alignment,
      relocations: accumulator.relocations,
    });
  }

  // `--defsym` takes effect after the walk: it may fill in a name that was only
  // referenced, but must not silently shadow a label the source defined.
  for (const [name, info] of definitions) {
    const existing = symbols.get(name);
    if (existing !== undefined && existing.address !== null) {
      throw new Error(`--defsym "${name}" conflicts with a source label of the same name`);
    }
    symbols.set(name, info);
  }

  return { symbols, hasCompressed, globalLabels: globals, sections };
};

// Match a `symbol=value` definition: a valid symbol name, then '=', then anything.
const SYMBOL_DEFINITION = /^([A-Za-z_.$][A-Za-z0-9_.$]*)=(.*)$/;

/**
 * Parse one `symbol=value` definition into an absolute symbol record.
 *
 * @param definition - Raw definition supplied through `defsym`.
 * @returns The symbol name and its record.
 * @throws Error if the definition is malformed or its value is not a
 * nonnegative integer that fits in a safe integer.
 */
const parseDefinition = (definition: string): [string, SymbolInfo] => {
  // A symbol name, then '=', then the value text (which may be empty or invalid).
  const parsed = SYMBOL_DEFINITION.exec(definition);
  if (parsed === null) throw new Error(`--defsym expects symbol=value, got "${definition}"`);
  const value = parseIntegerLiteral(parsed[2]!);
  if (value === null) {
    throw new Error(`--defsym value for "${parsed[1]}" must be an integer`);
  }
  return [
    parsed[1]!,
    { address: safeInteger(value, `Value of ${parsed[1]}`), section: null, global: true },
  ];
};
