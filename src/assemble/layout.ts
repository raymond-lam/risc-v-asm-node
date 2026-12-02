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
import type { RelocationSpec } from '#assemble/parse';
import type { Statement } from '#assemble/parse';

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
  /** Source-level `.section` flag letters (e.g. `"aw"`), or null when unspecified. */
  flags: string | null;
  /** Source-level `.section` type name (`progbits`/`nobits`), or null when unspecified. */
  sectionType: string | null;
}>;

/**
 * One emitted chunk of section content, tagged with the section it belongs to.
 * The encoder produces these so the ELF writer can route bytes by section
 * without relying on the stream's ordering or length.
 */
export type SectionChunk = Readonly<{ section: string; bytes: Uint8Array }>;

/**
 * Whether a section occupies no file space (SHT_NOBITS).
 *
 * @param name - Section name.
 * @param sectionType - Source-level `.section` type, or null.
 * @returns True when the section is `.bss` or explicitly declared `nobits`.
 */
export const sectionIsNoBits = (name: string, sectionType: string | null): boolean =>
  name === '.bss' || sectionType === 'nobits';

/**
 * Default source-level flags for a section that never declared any.
 *
 * @param name - Section name.
 * @returns The implied gas flag letters (`ax`, `aw`, or `a`).
 */
export const sectionDefaultFlags = (name: string): string => {
  if (name === TEXT_SECTION) return 'ax';
  if (name === '.data' || name === '.bss') return 'aw';
  return 'a';
};

/**
 * Whether a section holds executable code (used to choose instruction padding).
 *
 * @param name - Section name.
 * @param flags - Declared `.section` flag letters, or null for defaults.
 * @returns True when the effective flags include `x`.
 */
export const sectionIsExecutable = (name: string, flags: string | null): boolean =>
  (flags ?? sectionDefaultFlags(name)).includes('x');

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
    {
      size: number;
      alignment: number;
      relocations: RelocationSpec[];
      present: boolean;
      flags: string | null;
      sectionType: string | null;
    }
  >([
    [
      TEXT_SECTION,
      {
        size: 0,
        alignment: sectionDefaultAlignment(TEXT_SECTION),
        relocations: [],
        present: true,
        flags: null,
        sectionType: null,
      },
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
        flags: null,
        sectionType: null,
      };
      sectionAccumulators.set(statement.section, accumulator);
    }
    accumulator.present = true;

    // A `.section` directive carries the target section's flag letters and type.
    // Re-declaration: an absent attribute leaves the recorded one unchanged, and
    // two conflicting non-null values are an error.
    if ('sectionType' in statement) {
      if (statement.flags !== null) {
        if (accumulator.flags !== null && accumulator.flags !== statement.flags) {
          throw new Error(
            `${statement.source.name}:${statement.source.line}: conflicting flags for section ` +
              `"${statement.section}": "${accumulator.flags}" vs "${statement.flags}"`
          );
        }
        accumulator.flags = statement.flags;
      }
      if (statement.sectionType !== null) {
        if (accumulator.sectionType !== null && accumulator.sectionType !== statement.sectionType) {
          throw new Error(
            `${statement.source.name}:${statement.source.line}: conflicting type for section ` +
              `"${statement.section}": "${accumulator.sectionType}" vs "${statement.sectionType}"`
          );
        }
        accumulator.sectionType = statement.sectionType;
      }
    }

    // Labels bind to the address of the statement they are attached to.
    for (const label of statement.labels) {
      symbols.set(label, {
        address: statement.address,
        section: statement.section,
        global: globals.has(label),
      });
    }

    if ('symbols' in statement) {
      for (const name of statement.symbols) globals.add(name);
      continue;
    }

    accumulator.size += statement.size;
    accumulator.relocations.push(...statement.relocations);
    if (statement.compressed) hasCompressed = true;

    if ('mnemonic' in statement) {
      // A mention is not a definition: undefined symbols are global.  Relocated
      // operands carry their symbol on the relocation, not the operand text.
      for (const symbol of statement.references) noteReference(symbol);
      for (const relocation of statement.relocations) noteReference(relocation.symbolName);
      continue;
    }
    if (!('name' in statement)) continue;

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
      flags: accumulator.flags,
      sectionType: accumulator.sectionType,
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
  const address = Number(value);
  if (!Number.isSafeInteger(address) || BigInt(address) !== value || address < 0) {
    throw new Error(`Value of ${parsed[1]} must be a nonnegative safe integer, got ${value}`);
  }
  return [parsed[1]!, { address, section: null, global: true }];
};
