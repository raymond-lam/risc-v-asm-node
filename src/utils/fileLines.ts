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

import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import type { SourceLine } from '#utils/sourceLine';

/**
 * Yield lines from each input file in order, closing streams after use.  Each
 * line records its file path and its one-based line number.
 *
 * @param filePaths - File paths to read.
 * @yields Lines from each file.
 */
const fileLines = async function* (filePaths: readonly string[]): AsyncGenerator<SourceLine> {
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

export default fileLines;
