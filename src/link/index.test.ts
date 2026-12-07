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
 * Integration tests for the linker composition root.
 *
 * Each test drives `link` end to end — ET_REL objects in, an ELF64 ET_EXEC
 * executable out — and compares the whole executable against the golden bytes
 * in `#testing/elf`. The input objects are themselves golden assembler output,
 * so the tests cover decode, symbol resolution, placement, relocation, and
 * emission without re-parsing anything.
 */

import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { link } from '#link';
import {
  CALLEE_OBJECT,
  CALLER_OBJECT,
  LINK_ADDRESSED_EXEC,
  LINK_CROSS_EXEC,
  LINK_DEFSYM_EXEC,
  LINK_SCRIPT_EXEC,
  LINK_SCRIPT_TEXT,
  LINK_SINGLE_EXEC,
  RELOCS_OBJECT,
} from '#testing/elf';
import { collectBytes } from '#testing/stream';

test('link emits an ET_EXEC executable for a single object', async () => {
  const executable = await collectBytes(link([RELOCS_OBJECT], { entry: 'entry' }));

  assert.deepEqual(executable, LINK_SINGLE_EXEC);
});

test('link resolves a symbol defined by another object', async () => {
  const executable = await collectBytes(link([CALLER_OBJECT, CALLEE_OBJECT], { entry: 'entry' }));

  assert.deepEqual(executable, LINK_CROSS_EXEC);
});

test('link honours textStart and dataStart', async () => {
  const executable = await collectBytes(
    link([RELOCS_OBJECT], { entry: 'entry', textStart: 0x400000n, dataStart: 0x500000n })
  );

  assert.deepEqual(executable, LINK_ADDRESSED_EXEC);
});

test('link places sections from a linker script and takes ENTRY from it', async () => {
  const executable = await collectBytes(link([RELOCS_OBJECT], { script: LINK_SCRIPT_TEXT }));

  assert.deepEqual(executable, LINK_SCRIPT_EXEC);
});

test('link applies defsym definitions to an unresolved reference', async () => {
  const executable = await collectBytes(
    link([CALLER_OBJECT], { entry: 'entry', defsym: new Map([['other', 0x20000n]]) })
  );

  assert.deepEqual(executable, LINK_DEFSYM_EXEC);
});

test('link reads objects from paths and produces the same bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-link-'));
  const objectPath = join(dir, 'input.o');
  await writeFile(objectPath, RELOCS_OBJECT);

  const executable = await collectBytes(link([objectPath], { entry: 'entry' }));

  assert.deepEqual(executable, LINK_SINGLE_EXEC);
});

test('link rejects undefined symbols by default', async () => {
  await assert.rejects(
    collectBytes(link([CALLER_OBJECT], { entry: 'entry' })),
    /Undefined symbol: other/
  );
});

test('link allows undefined symbols when requested', async () => {
  const executable = await collectBytes(
    link([CALLER_OBJECT], { entry: 'entry', allowUndefined: true })
  );

  assert.ok(executable.length > 0);
  assert.deepEqual([...executable.subarray(0, 4)], [0x7f, 0x45, 0x4c, 0x46]);
});

test('link rejects multiple strong definitions of one symbol', async () => {
  await assert.rejects(
    collectBytes(link([CALLEE_OBJECT, CALLEE_OBJECT], { entry: 'other' })),
    /Multiple definition.*other/
  );
});

test('link rejects an empty input list', async () => {
  await assert.rejects(collectBytes(link([])), /No input files/);
});
