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

import { encode } from '#assemble/encode';
import { summarizeLayout, sectionIsExecutable, sectionIsNoBits } from '#assemble/layout';
import { computeElfParts, writeElfStream } from '#assemble/elf';
import { parse } from '#assemble/parse';
import type { SourceLine } from '#assemble/source';
import { fileLines, textLines } from '#assemble/source';

export { INSTRUCTION_MAP } from '#assemble/instructions';

type AssembleOptions = Readonly<{
  defsym?: readonly string[];
  marchAttr?: boolean;
  extensions?: ReadonlySet<string> | null;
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
 * @param options - Predefined symbols, extension allow-list, and ELF options.
 * @yields The ELF64 ET_REL object as a sequence of byte chunks.
 */
/**
 * Open a fresh stream of source lines for one pass over the input.
 *
 * @param input - Assembly source text, or file paths read in array order.
 * @returns A new async iterable of source lines.
 */
const openSource = (input: string | readonly string[]): AsyncIterable<SourceLine> =>
  typeof input === 'string' ? textLines(input) : fileLines(input);

export async function* assemble(
  input: string | readonly string[],
  options: AssembleOptions = {}
): AsyncGenerator<Uint8Array> {
  const extensions = options.extensions ?? null;

  // Pass 1: resolve labels, --defsym definitions, and section metadata.
  const summary = await summarizeLayout(parse(openSource(input), 0, extensions), options.defsym);

  // The encoder resolves symbol operands to plain addresses.
  const addresses = new Map(
    [...summary.symbols].flatMap(([name, info]) =>
      info.address === null ? [] : [[name, info.address]]
    )
  );

  // Sections that occupy no file space (`.bss` and any `@nobits` section) are
  // skipped by the encoder so their bytes are never materialized.
  const noBitsSections = new Set(
    [...summary.sections]
      .filter(([name, info]) => sectionIsNoBits(name, info.sectionType))
      .map(([name]) => name)
  );
  // Executable sections (`.text` and any `x`-flagged custom section) pad with
  // valid instructions; everything else pads with zero bytes.
  const executableSections = new Set(
    [...summary.sections]
      .filter(([name, info]) => sectionIsExecutable(name, info.flags))
      .map(([name]) => name)
  );

  const parts = computeElfParts(summary, options.marchAttr ?? true);

  // Pass 2: stream the ELF file.  encode() tags every chunk with its section;
  // writeElfStream streams `.text` and places the rest by section offset.
  yield* writeElfStream(
    encode(parse(openSource(input)), addresses, noBitsSections, executableSections),
    parts
  );
}
