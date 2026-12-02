import { Readable } from 'node:stream';
import { parse } from '#assemble/parse';
import type { Statement } from '#assemble/parse';

/**
 * Turn an array of source lines into an async line stream.
 *
 * @param lines - Source lines in assembly order.
 * @returns An async iterable over the supplied lines.
 */
export const sourceLines = (lines: readonly string[]): AsyncIterable<string> =>
  Readable.from(lines);

/**
 * Turn an array of values into an async iterable stream.
 *
 * @param items - Values in order.
 * @returns An async iterable over the supplied values.
 */
export const asyncItems = <T>(items: readonly T[]): AsyncIterable<T> => Readable.from(items);

/**
 * Parse source lines into placed statements, numbering from one.
 *
 * @param lines - Source lines in assembly order.
 * @param startAddress - Address assigned to the first `.text` byte.
 * @returns An async iterable over the placed statements.
 */
export const sourceStatements = (
  lines: readonly string[],
  startAddress = 0
): AsyncIterable<Statement> =>
  parse(
    asyncItems(lines.map((text, index) => ({ text, source: { name: 'source', line: index + 1 } }))),
    startAddress
  );

/**
 * Collect an async byte stream into one contiguous buffer.
 *
 * @param chunks - Byte chunks in output order.
 * @returns All chunks concatenated into a single `Uint8Array`.
 */
export const collectBytes = async (chunks: AsyncIterable<Uint8Array>): Promise<Uint8Array> => {
  const collected: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of chunks) {
    collected.push(chunk);
    length += chunk.length;
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of collected) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
};
