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
import test from 'node:test';

import resolveSymbols from '#link/resolve-symbols';
import type { InputObject, InputSymbol } from '#link/elf';

/** Create an input symbol with overridable ELF fields. */
const makeSymbol = (name: string, overrides: Partial<InputSymbol> = {}): InputSymbol => ({
  name,
  value: 0n,
  size: 0n,
  binding: 1,
  type: 0,
  sectionIndex: 1,
  sectionName: '.text',
  ...overrides,
});

/** Create an input object containing only the supplied symbols. */
const makeObject = (name: string, symbols: readonly InputSymbol[]): InputObject => ({
  name,
  sections: [],
  symbols,
  flags: 0,
});

test('resolveSymbols resolves a definition referenced by another object', () => {
  const objects = [
    makeObject('main.o', [makeSymbol('target', { sectionIndex: 0, sectionName: null })]),
    makeObject('target.o', [makeSymbol('target', { value: 4n })]),
  ];
  const addresses = new Map([['target.o', new Map([['.text', 0x1000n]])]]);

  const result = resolveSymbols(objects, addresses);

  assert.deepEqual(result.symbols.get('target'), {
    name: 'target',
    address: 0x1004n,
    global: true,
    weak: false,
  });
  assert.deepEqual(result.undefined, []);
});

test('resolveSymbols rejects multiple strong definitions', () => {
  const objects = [
    makeObject('a.o', [makeSymbol('duplicate')]),
    makeObject('b.o', [makeSymbol('duplicate')]),
  ];
  const addresses = new Map([
    ['a.o', new Map([['.text', 0x1000n]])],
    ['b.o', new Map([['.text', 0x2000n]])],
  ]);

  assert.throws(() => resolveSymbols(objects, addresses), /Multiple definition.*duplicate/);
});

test('resolveSymbols reports undefined symbols unless they are allowed', () => {
  const objects = [
    makeObject('main.o', [
      makeSymbol('missing', { sectionIndex: 0, sectionName: null }),
      makeSymbol('alsoMissing', { sectionIndex: 0, sectionName: null }),
    ]),
  ];

  assert.throws(
    () => resolveSymbols(objects, new Map()),
    /Undefined symbols: missing, alsoMissing/
  );
  assert.deepEqual(resolveSymbols(objects, new Map(), undefined, true), {
    symbols: new Map(),
    undefined: ['missing', 'alsoMissing'],
  });
});

test('resolveSymbols selects a strong definition over weak definitions', () => {
  const objects = [
    makeObject('weak-first.o', [
      makeSymbol('foo', { binding: 2, value: 4n }),
      makeSymbol('bar', { value: 8n }),
    ]),
    makeObject('strong.o', [
      makeSymbol('foo', { value: 12n }),
      makeSymbol('bar', { binding: 2, value: 16n }),
    ]),
  ];
  const addresses = new Map([
    ['weak-first.o', new Map([['.text', 0x1000n]])],
    ['strong.o', new Map([['.text', 0x2000n]])],
  ]);

  const { symbols } = resolveSymbols(objects, addresses);

  assert.equal(symbols.get('foo')?.address, 0x200cn);
  assert.equal(symbols.get('foo')?.weak, false);
  assert.equal(symbols.get('bar')?.address, 0x1008n);
  assert.equal(symbols.get('bar')?.weak, false);
});

test('resolveSymbols treats defsym entries as absolute strong definitions', () => {
  const objects = [
    makeObject('main.o', [makeSymbol('absolute', { sectionIndex: 0, sectionName: null })]),
  ];
  const defsym = new Map([['absolute', 0x8000n]]);

  const result = resolveSymbols(objects, new Map(), defsym);

  assert.equal(result.symbols.get('absolute')?.address, 0x8000n);
  assert.deepEqual(result.undefined, []);
});

test('resolveSymbols resolves ELF absolute symbols without a section address', () => {
  const objects = [
    makeObject('absolute.o', [
      makeSymbol('absolute', { value: 0x1234n, sectionIndex: 0xfff1, sectionName: null }),
    ]),
  ];

  const { symbols } = resolveSymbols(objects, new Map());

  assert.equal(symbols.get('absolute')?.address, 0x1234n);
});

test('resolveSymbols preserves addresses above 2^53', () => {
  const objects = [
    makeObject('high.o', [
      makeSymbol('high', { value: 0x20_0000_0000_0001n, sectionIndex: 0xfff1, sectionName: null }),
    ]),
  ];

  const { symbols } = resolveSymbols(objects, new Map());

  assert.equal(symbols.get('high')?.address, 0x20_0000_0000_0001n);
});

test('resolveSymbols does not export local symbols', () => {
  const objects = [
    makeObject('local.o', [makeSymbol('private', { binding: 0 })]),
    makeObject('global.o', [makeSymbol('private', { value: 4n })]),
  ];
  const addresses = new Map([['global.o', new Map([['.text', 0x3000n]])]]);

  const { symbols } = resolveSymbols(objects, addresses);

  assert.equal(symbols.size, 1);
  assert.equal(symbols.get('private')?.address, 0x3004n);
});
