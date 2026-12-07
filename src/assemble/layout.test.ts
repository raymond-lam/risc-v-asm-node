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

import { summarizeLayout } from '#assemble/layout';
import type { RelocationSpec, Statement } from '#assemble/parse';

const placement = (section: string, address: number, size: number, line = 1) => ({
  labels: [] as readonly string[],
  source: { name: 'layout.test', line },
  section,
  address,
  size,
  relocations: [] as readonly RelocationSpec[],
  compressed: false,
  alignment: 0,
});

const instruction = (
  address: number,
  size: number,
  options: Readonly<{
    labels?: readonly string[];
    section?: string;
    references?: readonly string[];
    relocations?: readonly RelocationSpec[];
    compressed?: boolean;
  }> = {}
): Statement => ({
  ...placement(options.section ?? '.text', address, size),
  labels: options.labels ?? [],
  relocations: options.relocations ?? [],
  compressed: options.compressed ?? false,
  kind: 'instruction',
  mnemonic: 'addi',
  operands: [],
  signature: { sourceSignature: [], encoderSignature: [] },
  modifiedOperands: [],
  references: options.references ?? [],
});

const trailingLabels = (
  labels: readonly string[],
  address: number,
  section = '.text'
): Statement => ({ ...placement(section, address, 0), kind: null, labels });

const data = (
  section: string,
  address: number,
  size: number,
  alignment = 0,
  relocations: readonly RelocationSpec[] = []
): Statement => ({
  ...placement(section, address, size),
  name: '.word',
  elementSize: 4,
  operands: [],
  alignment,
  relocations,
});

const globals = (symbols: readonly string[], line = 1): Statement => ({
  ...placement('.text', 0, 0, line),
  name: '.globl',
  symbols,
});

const section = (
  name: string,
  flags: string | null,
  sectionType: string | null,
  line = 1
): Statement => ({ ...placement(name, 0, 0, line), name: '.section', flags, sectionType });

const relocation = (sectionName: string, symbolName: string): RelocationSpec => ({
  offset: 4,
  section: sectionName,
  type: 2,
  symbolName,
  addend: 8,
});

const summarize = (statements: readonly Statement[] = [], defsym: readonly string[] = []) =>
  summarizeLayout(Readable.from(statements), defsym);

test('labels bind to their attached statement addresses', async () => {
  const { symbols } = await summarize([
    instruction(12, 4, { labels: ['outer', 'inner'] }),
    trailingLabels(['next', 'last'], 16),
  ]);

  assert.deepEqual(symbols.get('outer'), { address: 12, section: '.text', global: false });
  assert.deepEqual(symbols.get('inner'), { address: 12, section: '.text', global: false });
  assert.deepEqual(symbols.get('next'), { address: 16, section: '.text', global: false });
  assert.deepEqual(symbols.get('last'), { address: 16, section: '.text', global: false });
});

test('referenced-only symbols are undefined globals and later definitions bind normally', async () => {
  const { symbols } = await summarize([
    instruction(0, 4, { references: ['missing', 'later'] }),
    instruction(4, 4, { labels: ['later'] }),
  ]);

  assert.deepEqual(symbols.get('missing'), { address: null, section: null, global: true });
  assert.deepEqual(symbols.get('later'), { address: 4, section: '.text', global: false });
});

test('layout folds section sizes, alignment, relocations, flags, types, and compression', async () => {
  const dataRelocation = relocation('.data', 'external');
  const { sections, hasCompressed } = await summarize([
    instruction(0, 2, { compressed: true }),
    data('.data', 0, 3, 16, [dataRelocation]),
    section('.custom', 'aw', 'progbits'),
    data('.custom', 0, 5, 4),
    section('.scratch', null, 'nobits'),
    data('.scratch', 0, 32, 8),
  ]);

  assert.equal(hasCompressed, true);
  assert.deepEqual(sections.get('.text'), {
    name: '.text',
    size: 2,
    alignment: 4,
    relocations: [],
    flags: null,
    sectionType: null,
  });
  assert.deepEqual(sections.get('.data'), {
    name: '.data',
    size: 3,
    alignment: 16,
    relocations: [dataRelocation],
    flags: null,
    sectionType: null,
  });
  assert.deepEqual(sections.get('.custom'), {
    name: '.custom',
    size: 5,
    alignment: 8,
    relocations: [],
    flags: 'aw',
    sectionType: 'progbits',
  });
  assert.deepEqual(sections.get('.scratch'), {
    name: '.scratch',
    size: 32,
    alignment: 8,
    relocations: [],
    flags: null,
    sectionType: 'nobits',
  });
});

test('layout records instruction relocations and their referenced symbols', async () => {
  const branchRelocation = relocation('.text', 'target');
  const { sections, symbols } = await summarize([
    instruction(0, 4, { relocations: [branchRelocation] }),
  ]);

  assert.deepEqual(sections.get('.text')?.relocations, [branchRelocation]);
  assert.deepEqual(symbols.get('target'), { address: null, section: null, global: true });
});

test('.globl applies before or after definitions and retains undefined global names', async () => {
  const { symbols, globalLabels } = await summarize([
    globals(['before', 'missing']),
    instruction(0, 4, { labels: ['before', 'after'] }),
    globals(['after']),
  ]);

  assert.equal(symbols.get('before')?.global, true);
  assert.equal(symbols.get('after')?.global, true);
  assert.equal(symbols.has('missing'), false);
  assert.deepEqual(globalLabels, new Set(['before', 'missing', 'after']));
});

test('conflicting section flags and types are rejected with their locations', async () => {
  await assert.rejects(
    summarize([section('.custom', 'a', 'progbits'), section('.custom', 'aw', null, 9)]),
    /layout\.test:9: conflicting flags for section "\.custom": "a" vs "aw"/
  );
  await assert.rejects(
    summarize([section('.custom', null, 'progbits'), section('.custom', null, 'nobits', 11)]),
    /layout\.test:11: conflicting type for section "\.custom": "progbits" vs "nobits"/
  );
});

test('defsym definitions become absolute globals in every accepted literal form', async () => {
  const { symbols } = await summarize(
    [],
    ['value=42', '_private=0x10', '.local=0b10_1010', '$dollar=7']
  );

  assert.deepEqual(
    [...symbols],
    [
      ['value', { address: 42, section: null, global: true }],
      ['_private', { address: 16, section: null, global: true }],
      ['.local', { address: 42, section: null, global: true }],
      ['$dollar', { address: 7, section: null, global: true }],
    ]
  );
});

test('defsym rejects malformed names, values, negative values, and unsafe integers', async () => {
  const cases: readonly (readonly [string, RegExp])[] = [
    ['value', /--defsym expects symbol=value, got "value"/],
    ['=42', /--defsym expects symbol=value/],
    ['1value=42', /--defsym expects symbol=value/],
    ['value=abc', /--defsym value for "value" must be an integer/],
    ['value=', /--defsym value for "value" must be an integer/],
    ['value=-1', /must be a nonnegative safe integer/],
    ['value=9007199254740992', /must be a nonnegative safe integer/],
  ];

  for (const [definition, error] of cases) {
    await assert.rejects(summarize([], [definition]), error, definition);
  }
});

test('defsym fills a referenced-only name', async () => {
  const { symbols } = await summarize(
    [instruction(0, 4, { references: ['elsewhere'] })],
    ['elsewhere=8']
  );

  assert.deepEqual(symbols.get('elsewhere'), { address: 8, section: null, global: true });
});

test('defsym conflicts with a defined source label', async () => {
  await assert.rejects(
    summarize([instruction(0, 4, { labels: ['start'] })], ['start=1']),
    /--defsym "start" conflicts with a source label of the same name/
  );
});
