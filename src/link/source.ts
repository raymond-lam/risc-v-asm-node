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

// Random-access binary input, independent of the format being decoded.  File
// and memory sources share positional reads and bigint offsets; callers supply
// a description only to give range failures useful context.

import { open } from 'node:fs/promises';

import { toBufferSize } from '#utils/bytes';

/** A random-access binary input with 64-bit offsets and sizes. */
export type BinarySource = Readonly<{
  /** File path or label used in diagnostics. */
  name: string;
  /** Total input size in bytes. */
  size: bigint;
  /** Read an independently owned byte range. */
  read(offset: bigint, size: bigint, description: string): Uint8Array | Promise<Uint8Array>;
  /** Release resources held by the source. */
  close(): Promise<void>;
}>;

/** Check that a source byte range is representable and contained in the input. */
export const assertSourceRange = (
  source: BinarySource,
  offset: bigint,
  size: bigint,
  description: string
): void => {
  if (offset < 0n || size < 0n || offset + size > source.size) {
    throw new Error(`${source.name}: ${description} lies outside the file`);
  }
};

/** Create a random-access source over a complete in-memory byte array. */
export const memoryBinarySource = (bytes: Uint8Array, name: string): BinarySource => {
  const source: BinarySource = {
    name,
    size: BigInt(bytes.byteLength),
    read: (offset, size, description) => {
      assertSourceRange(source, offset, size, description);
      const start = toBufferSize(offset, 'read offset');
      const length = toBufferSize(size, 'read size');
      const copy = new Uint8Array(length);
      copy.set(bytes.subarray(start, start + length));
      return copy;
    },
    close: () => Promise.resolve(),
  };
  return source;
};

/**
 * Open a file as a random-access source. The caller must close the returned source.
 *
 * @param path - File path, also used in diagnostics.
 * @returns The open file source.
 */
export const openFileBinarySource = async (path: string): Promise<BinarySource> => {
  const handle = await open(path, 'r');
  const close = async (): Promise<void> => {
    await handle.close().catch(() => undefined);
  };
  try {
    const { size } = await handle.stat({ bigint: true });
    const source: BinarySource = {
      name: path,
      size,
      read: async (offset, readSize, description) => {
        assertSourceRange(source, offset, readSize, description);
        const length = toBufferSize(readSize, description);
        const bytes = new Uint8Array(length);
        let totalRead = 0;
        while (totalRead < length) {
          const { bytesRead } = await handle.read(
            bytes,
            totalRead,
            length - totalRead,
            offset + BigInt(totalRead)
          );
          if (bytesRead === 0) {
            throw new Error(`${path}: premature EOF while reading ${description}`);
          }
          totalRead += bytesRead;
        }
        return bytes;
      },
      close,
    };
    return source;
  } catch (error) {
    await close();
    throw error;
  }
};
