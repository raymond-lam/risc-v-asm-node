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

/**
 * Test helper: collect the full encoding result from the encode generator.
 * This is a convenience wrapper used only by tests; it is not part of the
 * production public API.
 */

import { Readable } from 'node:stream';
import { encode } from '#assemble/encode';
import type { Statement } from '#assemble/parse';
import type { RelocationSpec } from '#assemble/parse';
import { sourceStatements } from '#testing/stream';

/**
 * Iterate the encode generator and concatenate all instruction byte chunks into
 * a single buffer.  Relocations and the compressed flag are read from the placed
 * statements, which is where the statements pass decides them.
 *
 * @param lines - Source lines in assembly order.
 * @param symbols - Symbol-table mapping label names to byte addresses.
 * @param baseAddress - Address assigned to the first instruction byte.
 * @returns Concatenated text bytes plus the relocations and compressed flag.
 */
export const collectEncode = async (
  lines: AsyncIterable<string>,
  symbols: ReadonlyMap<string, number>,
  baseAddress = 0
): Promise<{
  readonly textBytes: Uint8Array;
  readonly relocations: readonly RelocationSpec[];
  readonly hasCompressed: boolean;
}> => {
  const texts: string[] = [];
  for await (const line of lines) texts.push(line);

  const statements: Statement[] = [];
  for await (const statement of sourceStatements(texts, baseAddress)) statements.push(statement);

  const chunks: Uint8Array[] = [];
  for await (const chunk of encode(Readable.from(statements), symbols)) {
    if (chunk.section === '.text') chunks.push(chunk.bytes);
  }

  const textBytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    textBytes.set(chunk, offset);
    offset += chunk.length;
  }

  return {
    textBytes,
    relocations: statements.flatMap((statement) => statement.relocations),
    hasCompressed: statements.some((statement) => statement.compressed),
  };
};
