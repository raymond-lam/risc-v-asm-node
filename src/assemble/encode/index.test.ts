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
import { Readable } from 'node:stream';
import test from 'node:test';

import { encode } from '#assemble/encode';
import { INSTRUCTION_MAP } from '#assemble/instructions';
import type { SectionChunk } from '#assemble/layout';
import type { Statement } from '#assemble/parse';
import type { DataOperand } from '#assemble/parse/types';

const placement = (section: string, size: number, line = 1) => ({
  labels: [],
  source: { name: 'encode.test', line },
  section,
  address: 0,
  size,
  relocations: [],
  compressed: false,
  alignment: 0,
});

const instruction = (section = '.text', size = 4): Statement => ({
  ...placement(section, size),
  kind: 'instruction',
  mnemonic: 'addi',
  operands: [],
  signature: INSTRUCTION_MAP.get('addi')!.signatures[0]!,
  modifiedOperands: ['x1', 'x0', '42'],
  references: [],
});

const data = (
  section: string,
  elementSize: number,
  operands: readonly DataOperand[]
): Statement => ({
  ...placement(section, operands.length * elementSize),
  name: '.word',
  elementSize,
  operands,
});

const collect = async (
  statements: readonly Statement[],
  noBitsSections: ReadonlySet<string> = new Set(),
  executableSections: ReadonlySet<string> = new Set(['.text'])
): Promise<SectionChunk[]> => {
  const chunks: SectionChunk[] = [];
  for await (const chunk of encode(
    Readable.from(statements),
    new Map<string, number>(),
    noBitsSections,
    executableSections
  )) {
    chunks.push(chunk);
  }
  return chunks;
};

test('encode tags exact instruction and directive chunks by section and omits NOBITS', async () => {
  const statements: Statement[] = [
    instruction(),
    data('.data', 4, [{ kind: 'number', value: 7n }]),
    { ...placement('.bss', 16), name: '.zero', size: 16, fill: null },
    data('.rodata', 1, [{ kind: 'number', value: 2n }]),
    instruction(),
  ];

  assert.deepEqual(await collect(statements, new Set(['.bss'])), [
    { section: '.text', bytes: Uint8Array.from([0x93, 0x00, 0xa0, 0x02]) },
    { section: '.data', bytes: Uint8Array.from([7, 0, 0, 0]) },
    { section: '.rodata', bytes: Uint8Array.from([2]) },
    { section: '.text', bytes: Uint8Array.from([0x93, 0x00, 0xa0, 0x02]) },
  ]);
});

test('encode materializes numeric and symbolic data plus decoded strings', async () => {
  const statements: Statement[] = [
    data('.data', 4, [
      { kind: 'number', value: 0x78563412n },
      { kind: 'symbol', name: 'external', offset: 0n },
    ]),
    { ...placement('.rodata', 7), name: '.string', strings: ['a,b', 'é'] },
  ];

  assert.deepEqual(await collect(statements), [
    { section: '.data', bytes: Uint8Array.from([0x12, 0x34, 0x56, 0x78, 0, 0, 0, 0]) },
    {
      section: '.rodata',
      bytes: Uint8Array.from([0x61, 0x2c, 0x62, 0, 0xc3, 0xa9, 0]),
    },
  ]);
});

test('encode uses NOP and c.nop padding only in executable sections', async () => {
  const padding = (section: string, size: number): Statement => ({
    ...placement(section, size),
    name: '.balign',
    alignment: 16,
    fill: null,
    maxSkip: null,
  });
  const nop = [0x13, 0, 0, 0];

  assert.deepEqual(
    await collect(
      [padding('.text', 6), padding('.init', 10), padding('.data', 6)],
      new Set(),
      new Set(['.text', '.init'])
    ),
    [
      { section: '.text', bytes: Uint8Array.from([...nop, 0x01, 0x00]) },
      { section: '.init', bytes: Uint8Array.from([...nop, ...nop, 0x01, 0x00]) },
      { section: '.data', bytes: new Uint8Array(6) },
    ]
  );
});

test('encode rejects odd executable padding with its statement location', async () => {
  const odd: Statement = {
    ...placement('.text', 1, 7),
    name: '.balign',
    alignment: 5,
    fill: null,
    maxSkip: null,
  };

  await assert.rejects(collect([odd]), /encode\.test:7: padding 1 byte\(s\)/);
});

test('encode rejects an encoder result whose size disagrees with placement', async () => {
  await assert.rejects(
    collect([instruction('.text', 2)]),
    /encode\.test:1: encoder produced 4 byte\(s\) but the statements pass sized it as 2/
  );
});

test('encode keeps 64-bit li immediates exact end to end', async () => {
  const li = (value: string, size: number): Statement => ({
    ...placement('.text', size),
    kind: 'instruction',
    mnemonic: 'li',
    operands: [],
    signature: INSTRUCTION_MAP.get('li')!.signatures[0]!,
    modifiedOperands: ['x1', value],
    references: [],
  });

  // 0xffffffffffffffff normalizes to -1: addi x1, x0, -1.
  const narrow = await collect([li('0xffffffffffffffff', 4)]);
  assert.deepEqual(narrow[0]!.bytes, Uint8Array.from([0x93, 0x00, 0xf0, 0xff]));

  // Above 2^53 the immediate must not round through a JavaScript number.
  const wide = await collect([li('0x7fffffffffffffff', 44)]);
  assert.deepEqual(wide[0]!.bytes, INSTRUCTION_MAP.get('li')!.encode(1, 0x7fffffff, 0xffffffff));
});
