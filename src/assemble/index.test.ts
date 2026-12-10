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
 * Integration tests for the assembler composition root.
 *
 * Each test drives `assemble` end to end — source text or file paths in, ELF64
 * ET_REL bytes out — and compares the whole object against the golden bytes in
 * `#testing/elf`. Nothing here re-parses the object, so a regression in layout,
 * encoding, or ELF emission surfaces as a byte difference.
 */

import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { assemble } from '#assemble';
import { ELF64_EHDR_SIZE } from '#elf';
import {
  COMPRESSED_OBJECT,
  COMPRESSED_SOURCE,
  DEFSYM_OBJECT,
  MULTI_FILE_OBJECT,
  NOP_OBJECT,
  NOP_WITH_ATTRIBUTES_OBJECT,
  RELOCS_OBJECT,
  RELOCS_SOURCE,
  SECTIONS_OBJECT,
  SECTIONS_SOURCE,
} from '#testing/elf';
import { collectBytes } from '#testing/stream';

const NOP_SOURCE = 'nop\n';

test('assemble streams the ELF header first and emits the exact object', async () => {
  const chunks: Uint8Array[] = [];
  for await (const chunk of assemble(NOP_SOURCE, { marchAttr: false })) chunks.push(chunk);

  assert.ok(chunks.length > 1, 'expected a header chunk followed by section chunks');
  assert.equal(chunks[0]?.length, ELF64_EHDR_SIZE, 'first chunk must be the ELF header');
  assert.deepEqual(await collectBytes(assemble(NOP_SOURCE, { marchAttr: false })), NOP_OBJECT);
});

test('assemble routes every section payload to its own file offset', async () => {
  const object = await collectBytes(assemble(SECTIONS_SOURCE, { marchAttr: false }));

  assert.deepEqual(object, SECTIONS_OBJECT);
  // `.bss` declares 8 bytes but contributes no file bytes, so the object is
  // smaller than the sum of its section sizes.
  assert.equal(object.length, 678);
});

test('assemble emits per-section RELA entries and a local-before-global symtab', async () => {
  const object = await collectBytes(assemble(RELOCS_SOURCE, { marchAttr: false }));

  assert.deepEqual(object, RELOCS_OBJECT);
  // HI20, LO12_I, BRANCH, and JAL relocations each occupy one 24-byte entry.
  assert.equal(object.length, 910);
});

test('assemble resolves labels across multiple input files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-multi-'));
  const first = join(dir, 'a.s');
  const second = join(dir, 'b.s');
  await writeFile(first, '.text\n  jal x0, other\n');
  await writeFile(second, '.text\nother:\n  nop\n');

  assert.deepEqual(
    await collectBytes(assemble([first, second], { marchAttr: false })),
    MULTI_FILE_OBJECT
  );
});

test('assemble emits --defsym definitions as absolute globals', async () => {
  const object = await collectBytes(
    assemble('.text\n  nop\n', { defsym: ['abs=0x1234'], marchAttr: false })
  );

  assert.deepEqual(object, DEFSYM_OBJECT);
});

test('assemble sets EF_RISCV_RVC and 2-byte text alignment for compressed code', async () => {
  const object = await collectBytes(assemble(COMPRESSED_SOURCE, { marchAttr: false }));

  assert.deepEqual(object, COMPRESSED_OBJECT);
  // c.nop then c.li x1, 5: four bytes of compressed instructions.
  assert.equal(object.length, 662);
});

test('assemble emits .riscv.attributes by default and omits them when disabled', async () => {
  assert.deepEqual(await collectBytes(assemble(NOP_SOURCE)), NOP_WITH_ATTRIBUTES_OBJECT);
  assert.deepEqual(await collectBytes(assemble(NOP_SOURCE, { marchAttr: false })), NOP_OBJECT);
});

test('assemble rejects an instruction whose extension is not enabled', async () => {
  await assert.rejects(
    collectBytes(assemble('mul x1, x2, x3\n', { extensions: new Set(['i']) })),
    /Instruction "mul" at line 1 requires extension "m" which is not enabled/
  );
});

test('assemble reports source errors with their line number', async () => {
  await assert.rejects(
    collectBytes(assemble('.text\n  bogus x1\n')),
    /source:2: unknown mnemonic "bogus"/
  );
});

test('assemble rejects a --defsym that collides with a source label', async () => {
  await assert.rejects(
    collectBytes(assemble('.text\nlbl:\n  nop\n', { defsym: ['lbl=1'] })),
    /--defsym "lbl" conflicts with a source label of the same name/
  );
});
