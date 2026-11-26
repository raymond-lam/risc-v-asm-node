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

import { Readable } from 'node:stream';

import { encode } from '#encode';
import { parseMarch, validateMarch } from '#march';
import { computeElfParts, writeElfStream } from '#elf';
import { summarizeLayout, definedSymbols } from '#layout';
import fileLines from '#utils/fileLines';

type AssembleOptions = Readonly<{
  defsym?: readonly string[];
  marchAttr?: boolean;
  march?: string;
}>;

/**
 * Assemble source text or file paths into an ELF64 ET_REL object.
 * A string is always source text; each array element is a file path.
 * Validation, symbol layout, and encoding begin when the returned generator
 * is iterated.
 *
 * The generator yields a sequence of chunks: first the ELF header, then
 * the .text section in one or more instruction-byte chunks, then the
 * trailer sections (.rela.text, .symtab, .strtab, .shstrtab, optional
 * .riscv.attributes, and the section header table).
 *
 * @param input - Assembly source text, or file paths read in array order.
 * @param options - Predefined symbol definitions and ELF options.
 * @yields The ELF64 ET_REL object as a sequence of byte chunks.
 */
export async function* assemble(
  input: string | readonly string[],
  options: AssembleOptions = {}
): AsyncGenerator<Uint8Array> {
  // Parse -march if provided.  Default (no flag) is unrestricted — every
  // mnemonic in INSTRUCTION_MAP assembles.
  let allowedExtensions: { set: ReadonlySet<string>; isa: string } | undefined;
  const marchValue = options.march;
  if (marchValue !== undefined) {
    const parsed = parseMarch(marchValue);
    validateMarch(marchValue, parsed);
    allowedExtensions = { set: parsed, isa: marchValue };
  }

  // Pass 1: Build symbol table with references and metadata.
  const summary = await summarizeLayout(
    typeof input === 'string' ? Readable.from(input.split(/\r?\n/)) : fileLines(input),
    0,
    allowedExtensions
  );

  // Merge --defsym definitions with source labels.  A name that appears in
  // both is a collision: defsym has lower precedence than a source label, but
  // emitting two symbols under one name produces an invalid object file.
  const predefinedSymbols = definedSymbols(options.defsym);
  for (const name of predefinedSymbols.keys()) {
    if (summary.symbols.has(name)) {
      throw new Error(`--defsym "${name}" conflicts with a source label of the same name`);
    }
  }
  const allSymbols = new Map([...predefinedSymbols, ...summary.symbols]);
  // The encoder resolves symbol operands to plain addresses.
  const addresses = new Map([...allSymbols].map(([name, info]) => [name, info.address]));

  // Compute ELF parts (header, trailer data) using pass-1 metadata.
  const parts = computeElfParts(summary, allSymbols, options.marchAttr);

  // Pass 2: Stream the ELF file.
  // encode() yields .text instruction chunks (streamed), then .data bytes
  // (buffered until EOF), then .rodata bytes (buffered until EOF).
  const textSize = summary.sections.get('.text')?.size ?? 0;
  const dataSize = summary.sections.get('.data')?.size ?? 0;
  yield* writeElfStream(
    encode(
      typeof input === 'string' ? Readable.from(input.split(/\r?\n/)) : fileLines(input),
      addresses,
      0
    ),
    parts,
    textSize,
    dataSize
  );
}
