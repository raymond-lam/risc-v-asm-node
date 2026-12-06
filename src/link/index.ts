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

/* oxlint-disable func-style -- Async generators cannot be written as arrow functions. */
/* oxlint-disable complexity -- link() orchestrates the full read→resolve→place→relocate→emit pipeline. */

// Linker orchestrator: decode ET_REL objects → resolve symbols → place sections
// → apply relocations → write ET_EXEC.
//
// The `link` function is the programmatic interface, mirroring `assemble`.

import { memoryBinarySource, openFileBinarySource } from '#link/source';
import type { InputObject } from '#link/elf';
import { decode } from '#link/elf';
import resolveSymbols from '#link/resolve-symbols';
import { collectSectionAddresses, placeSections } from '#link/placement';
import relocate from '#link/relocate';
import { writeExec } from '#link/elf';
import { parseLinkerScript } from '#link/script';

/** Options for the link() function. */
export type LinkOptions = Readonly<{
  /** Entry point symbol name (default: '_start'). */
  entry?: string;
  /** Base address for .text (default: 0x10000). */
  textStart?: bigint;
  /** Base address for .data (default: placed after preceding sections). */
  dataStart?: bigint;
  /** Additional absolute symbol definitions. */
  defsym?: ReadonlyMap<string, bigint>;
  /** Linker script text. */
  script?: string;
  /** Whether to allow undefined symbols (default: false). */
  allowUndefined?: boolean;
}>;

/** Reject addresses outside the unsigned 64-bit address space. */
const assertAddress = (value: bigint, description: string): void => {
  if (value < 0n || BigInt.asUintN(64, value) !== value) {
    throw new Error(`${description} is outside the 64-bit address space`);
  }
};

/**
 * Link ELF64 ET_REL object files into a static ELF64 ET_EXEC executable.
 *
 * Inputs are validated when iteration starts. An empty array means no input;
 * every entry must be an object-file path or an in-memory `Uint8Array`.
 *
 * @param input - Object-file paths and/or in-memory ET_REL objects to link.
 * @param options - Linker options (entry point, addresses, etc.).
 * @yields The ELF64 ET_EXEC executable as a sequence of byte chunks.
 * @throws {Error} If input is empty, symbols are undefined (unless allowUndefined), or linking fails.
 */
export async function* link(
  input: readonly (string | Uint8Array)[],
  options: LinkOptions = {}
): AsyncGenerator<Uint8Array> {
  if (!Array.isArray(input)) {
    throw new TypeError('link input must be an array of paths or Uint8Array objects');
  }
  const inputs: readonly (string | Uint8Array)[] = input;
  if (inputs.length === 0) {
    throw new Error('No input files');
  }
  for (const [index, entry] of inputs.entries()) {
    if (typeof entry !== 'string' && !(entry instanceof Uint8Array)) {
      throw new TypeError(
        `Invalid link input at index ${index}: expected an object-file path string or Uint8Array`
      );
    }
  }

  // Parse linker script if provided; its ENTRY directive sets the default entry.
  const script = options.script === undefined ? undefined : parseLinkerScript(options.script);
  const entry = options.entry ?? script?.entry ?? '_start';
  const textStart = options.textStart ?? 0x10000n;
  assertAddress(textStart, 'textStart');
  if (options.dataStart !== undefined) assertAddress(options.dataStart, 'dataStart');
  if (options.defsym !== undefined) {
    for (const [name, address] of options.defsym) assertAddress(address, `defsym ${name}`);
  }
  const allowUndefined = options.allowUndefined ?? false;

  // Read all input objects with bounded concurrency while preserving input order.
  const objects: InputObject[] = [];
  for (let start = 0; start < inputs.length; start += 8) {
    const batch = inputs.slice(start, start + 8);
    objects.push(
      ...(await Promise.all(
        batch.map(async (entry, index) => {
          const source =
            typeof entry === 'string'
              ? await openFileBinarySource(entry)
              : memoryBinarySource(entry, `memory[${start + index}]`);
          try {
            return await decode(source);
          } finally {
            await source.close();
          }
        })
      ))
    );
  }

  // Place sections (assign VMAs).
  const placements = placeSections(objects, textStart, {
    dataStart: options.dataStart,
    script,
  });

  // Resolve symbols against the input-section addresses implied by placement.
  const symbolTable = resolveSymbols(
    objects,
    collectSectionAddresses(placements),
    options.defsym,
    allowUndefined
  );

  if (symbolTable.undefined.length > 0 && !allowUndefined) {
    throw new Error(`Undefined symbols: ${symbolTable.undefined.join(', ')}`);
  }

  // Find entry point.
  const entrySymbol = symbolTable.symbols.get(entry);
  const entryAddress = entrySymbol?.address ?? textStart;

  // Apply relocations.
  const sectionBytes = relocate(objects, placements, symbolTable.symbols);

  // Compute ELF flags (OR all input flags).
  let flags = 0;
  for (const obj of objects) {
    flags |= obj.flags;
  }

  // Emit ET_EXEC.
  const output = writeExec(placements, sectionBytes, symbolTable.symbols, entryAddress, flags);

  yield output.bytes;
}
