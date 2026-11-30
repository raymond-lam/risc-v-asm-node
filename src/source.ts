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

// The provenance model for assembly source, plus the line sources that feed it.
// A line is never just text: it also carries the file it came from and its line
// number, so every later stage can report a real file:line without threading
// that context alongside the stream.

import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Readable } from 'node:stream';

/** Where a piece of source came from.  `line` is one-based. */
export type SourceLocation = Readonly<{
  name: string;
  line: number;
}>;

/** One raw source line together with its origin. */
export type SourceLine = Readonly<{
  text: string;
  source: SourceLocation;
}>;

/** Origin name recorded for source supplied as text rather than a file path. */
const TEXT_SOURCE_NAME = 'source';

/**
 * Turn in-memory assembly text into source lines, numbered from one.
 *
 * @param text - Assembly source text.
 * @param name - Origin name to record on every line.
 * @returns An async iterable over the text's lines.
 */
export const textLines = (text: string, name = TEXT_SOURCE_NAME): AsyncIterable<SourceLine> =>
  Readable.from(
    text.split(/\r?\n/).map((line, index) => ({ text: line, source: { name, line: index + 1 } }))
  );

/**
 * Yield lines from each input file in order, closing streams after use.  Each
 * line records its file path and its one-based line number.
 *
 * @param filePaths - File paths to read.
 * @yields Lines from each file.
 */
export const fileLines = async function* (
  filePaths: readonly string[]
): AsyncGenerator<SourceLine> {
  for (const file of filePaths) {
    const stream = createReadStream(file);
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    let lineNumber = 0;
    try {
      for await (const line of lines) {
        lineNumber += 1;
        yield { text: line, source: { name: file, line: lineNumber } };
      }
    } finally {
      lines.close();
      stream.destroy();
    }
  }
};
