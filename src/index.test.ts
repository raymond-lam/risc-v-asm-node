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
 * Integration tests for the public API surface and the assemble → link
 * pipeline.
 *
 * These drive the two exported operations in sequence exactly as a consumer
 * would: assemble source (or source files) into an object, feed that object to
 * the linker, and compare the resulting executable against the golden ET_EXEC
 * bytes in `#testing/elf`.
 */

import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { assemble, link } from '#index';
import * as publicApi from '#index';
import {
  CALLEE_SOURCE,
  CALLER_SOURCE,
  LINK_CROSS_EXEC,
  LINK_SINGLE_EXEC,
  RELOCS_SOURCE,
} from '#testing/elf';
import { collectBytes } from '#testing/stream';

test('public barrel exposes assemble and link functions', async () => {
  assert.deepEqual(Object.keys(publicApi).sort(), ['assemble', 'link']);
  const output = publicApi.assemble('nop');
  assert.strictEqual(typeof output.next, 'function');
  const buf = await collectBytes(output);
  // The ELF output should start with ELF magic (0x7f 'E' 'L' 'F')
  assert.strictEqual(buf[0], 0x7f);
  assert.strictEqual(buf[1], 0x45);
  assert.strictEqual(buf[2], 0x4c);
  assert.strictEqual(buf[3], 0x46);
});

test('assemble then link turns one source file into an executable', async () => {
  const object = await collectBytes(assemble(RELOCS_SOURCE));
  const executable = await collectBytes(link([object], { entry: 'entry' }));

  assert.deepEqual(executable, LINK_SINGLE_EXEC);
});

test('assemble then link resolves symbols across separately assembled files', async () => {
  const caller = await collectBytes(assemble(CALLER_SOURCE));
  const callee = await collectBytes(assemble(CALLEE_SOURCE));
  const executable = await collectBytes(link([caller, callee], { entry: 'entry' }));

  assert.deepEqual(executable, LINK_CROSS_EXEC);
});

test('link accepts an assembled object written to a file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-pipeline-'));
  const objectPath = join(dir, 'input.o');
  await writeFile(objectPath, await collectBytes(assemble(RELOCS_SOURCE)));

  const executable = await collectBytes(link([objectPath], { entry: 'entry' }));

  assert.deepEqual(executable, LINK_SINGLE_EXEC);
});
