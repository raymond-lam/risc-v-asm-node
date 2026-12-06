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

import type { InputObject, InputSymbol } from '#link/elf';
import { SHN_ABS, SHN_UNDEF, STB_LOCAL, STB_WEAK } from '#elf';

/** A resolved symbol with its final virtual address. */
export type ResolvedSymbol = Readonly<{
  name: string;
  /** Final virtual memory address. */
  address: bigint;
  /** Whether this is a global/weak symbol. */
  global: boolean;
  /** Whether this is a weak symbol. */
  weak: boolean;
}>;

/** Symbol table produced by resolution. */
type SymbolTable = Readonly<{
  /** All resolved symbols by name. */
  symbols: ReadonlyMap<string, ResolvedSymbol>;
  /** Symbols that remain undefined (allowed if allowUndefined). */
  undefined: readonly string[];
}>;

/** The input definition currently selected for a symbol name. */
type SymbolDefinition = Readonly<{
  symbol: ResolvedSymbol;
  sourceName: string;
}>;

/**
 * Compute a defined symbol's absolute or section-relative virtual address.
 *
 * @param objectName - Name of the object containing the symbol.
 * @param symbol - Defined input symbol.
 * @param sectionAddresses - Input-section VMAs keyed by object and section name.
 * @returns The symbol's final virtual address.
 * @throws Error when the symbol's input section has no assigned address.
 */
const resolveSymbolAddress = (
  objectName: string,
  symbol: InputSymbol,
  sectionAddresses: ReadonlyMap<string, ReadonlyMap<string, bigint>>
): bigint => {
  if (symbol.sectionIndex === SHN_ABS) return symbol.value;

  const sectionAddress =
    symbol.sectionName === null
      ? undefined
      : sectionAddresses.get(objectName)?.get(symbol.sectionName);
  if (sectionAddress === undefined) {
    throw new Error(
      `No address assigned for section "${symbol.sectionName ?? '<unknown>'}" ` +
        `in object "${objectName}" while resolving symbol "${symbol.name}"`
    );
  }
  return sectionAddress + symbol.value;
};

/**
 * Select a definition according to strong/weak precedence.
 *
 * @param definitions - Definitions selected so far.
 * @param symbol - Candidate definition.
 * @param sourceName - Object or option supplying the candidate.
 * @throws Error when both the existing and candidate definitions are strong.
 */
const recordDefinition = (
  definitions: Map<string, SymbolDefinition>,
  symbol: ResolvedSymbol,
  sourceName: string
): void => {
  const existing = definitions.get(symbol.name);
  if (existing === undefined || (existing.symbol.weak && !symbol.weak)) {
    definitions.set(symbol.name, { symbol, sourceName });
  } else if (!existing.symbol.weak && !symbol.weak) {
    throw new Error(
      `Multiple definition of symbol "${symbol.name}" in ` +
        `"${existing.sourceName}" and "${sourceName}"`
    );
  }
};

/**
 * Resolve global and weak symbols across all input objects.
 *
 * Local symbols remain private to their input objects. A strong definition
 * replaces a weak one, while duplicate strong definitions are rejected.
 * Absolute `defsym` definitions participate as strong global definitions.
 *
 * @param objects - Input objects whose symbols are being linked.
 * @param sectionAddresses - Input-section VMAs keyed by object and section name.
 * @param defsym - Additional absolute symbol definitions.
 * @param allowUndefined - Whether unresolved references may remain undefined.
 * @returns The selected symbol definitions and any permitted undefined names.
 * @throws Error for duplicate strong definitions, missing section addresses, or
 *   disallowed undefined symbols.
 */
const resolveSymbols = (
  objects: readonly InputObject[],
  sectionAddresses: ReadonlyMap<string, ReadonlyMap<string, bigint>>,
  defsym: ReadonlyMap<string, bigint> = new Map(),
  allowUndefined = false
): SymbolTable => {
  const definitions = new Map<string, SymbolDefinition>();
  const references = new Map<string, Set<string>>();

  for (const [name, address] of defsym) {
    definitions.set(name, {
      symbol: { name, address, global: true, weak: false },
      sourceName: '--defsym',
    });
  }

  for (const object of objects) {
    for (const inputSymbol of object.symbols) {
      if (inputSymbol.binding === STB_LOCAL || inputSymbol.name === '') continue;

      if (inputSymbol.sectionIndex === SHN_UNDEF) {
        const sources = references.get(inputSymbol.name) ?? new Set<string>();
        sources.add(object.name);
        references.set(inputSymbol.name, sources);
        continue;
      }

      const weak = inputSymbol.binding === STB_WEAK;
      const symbol: ResolvedSymbol = {
        name: inputSymbol.name,
        address: resolveSymbolAddress(object.name, inputSymbol, sectionAddresses),
        global: true,
        weak,
      };
      recordDefinition(definitions, symbol, object.name);
    }
  }

  const undefinedSymbols = [...references.keys()].filter((name) => !definitions.has(name));
  if (undefinedSymbols.length > 0 && !allowUndefined) {
    const referenceSources = new Set<string>();
    for (const name of undefinedSymbols) {
      for (const source of references.get(name)!) referenceSources.add(source);
    }
    throw new Error(
      `Undefined symbol${undefinedSymbols.length === 1 ? '' : 's'}: ${undefinedSymbols.join(', ')}` +
        `\nReferenced by: ${[...referenceSources].map((source) => `"${source}"`).join(', ')}`
    );
  }

  return {
    symbols: new Map([...definitions].map(([name, definition]) => [name, definition.symbol])),
    undefined: undefinedSymbols,
  };
};

export default resolveSymbols;
