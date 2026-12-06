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

import assert from 'node:assert/strict';
import { mkdtemp, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { memoryBinarySource, openFileBinarySource } from '#link/source';

test('memoryBinarySource reads independent ranges and rejects invalid ranges', async () => {
  const padded = Uint8Array.from([99, 1, 2, 3, 4, 99]);
  const bytes = padded.subarray(1, 5);
  const source = memoryBinarySource(bytes, 'memory.o');
  const range = await source.read(1n, 2n, 'test range');
  assert.deepEqual(range, Uint8Array.from([2, 3]));

  range[0] = 99;
  assert.equal(bytes[1], 2);
  assert.throws(
    () => source.read(3n, 2n, 'test range'),
    /memory\.o: test range lies outside the file/
  );
});

test('openFileBinarySource performs positional reads', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'riscv-binary-'));
  const path = join(dir, 'input.o');
  await writeFile(path, Uint8Array.from([1, 2, 3, 4]));

  const source = await openFileBinarySource(path);
  try {
    assert.equal(source.size, 4n);
    const range = await source.read(1n, 2n, 'test range');
    assert.deepEqual(range, Uint8Array.from([2, 3]));
  } finally {
    await source.close();
  }
});

test('openFileBinarySource reports a premature EOF and can be closed on errors', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'riscv-binary-'));
  const path = join(dir, 'input.o');
  await writeFile(path, Uint8Array.from([1, 2, 3, 4]));

  const source = await openFileBinarySource(path);
  try {
    await truncate(path, 1);
    await assert.rejects(
      async () => source.read(0n, 4n, 'truncated data'),
      /premature EOF while reading truncated data/
    );
  } finally {
    await source.close();
  }
});
