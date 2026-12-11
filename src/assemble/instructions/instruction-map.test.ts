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
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { INSTRUCTION_MAP } from '#assemble/instructions';
import * as canonical from '#assemble/instructions/canonical';
import * as pseudo from '#assemble/instructions/pseudo';

const registry = INSTRUCTION_MAP;
const canonicalEncoders = canonical as unknown as Record<string, unknown>;
const pseudoEncoders = pseudo as unknown as Record<string, unknown>;

const getEntry = (mnemonic: string) => {
  const result = registry.get(mnemonic);
  assert.ok(result, `missing mnemonic ${mnemonic}`);
  return result;
};

const canonicalPattern =
  /\/\*\* Encode (\S+) \([^)]*\) as a (16|32)-bit instruction\. \*\/\s*export const (encode\w+)/g;
const pseudoPattern = /\/\*\*([\s\S]*?)\*\/\s*export (?:const|\{)\s+(encode\w+)/g;

const parseCanonicalSource = (
  source: string
): Map<string, { exportName: string; length: number }> => {
  const expected = new Map<string, { exportName: string; length: number }>();
  for (const match of source.matchAll(canonicalPattern)) {
    expected.set(match[1]!, {
      exportName: match[3]!,
      length: Number(match[2]) / 8,
    });
  }
  return expected;
};

const parsePseudoSource = (
  source: string
): { variants: Map<string, string[]>; exportCount: number } => {
  const variants = new Map<string, string[]>();
  let exportCount = 0;
  for (const match of source.matchAll(pseudoPattern)) {
    exportCount += 1;
    const documentation = match[1]!.replace(/\s+/g, ' ');
    const mnemonic = /Encode (?:unmasked |masked )?([a-z][a-z0-9.]*)\b/.exec(documentation)?.[1];
    assert.ok(mnemonic, `cannot derive mnemonic for ${match[2]}`);
    const names = variants.get(mnemonic) ?? [];
    names.push(match[2]!);
    variants.set(mnemonic, names);
  }
  return { variants, exportCount };
};

const expectedPseudoEntries = (
  variants: ReadonlyMap<string, readonly string[]>
): Map<string, { exportName: string; length: number | 'callable' }> => {
  const primary: Readonly<Record<string, string>> = {
    la: 'encodeLa',
    call: 'encodeCall',
    tail: 'encodeTail',
    jr: 'encodeJr',
    fscsr: 'encodeFscsr',
    fsrm: 'encodeFsrm',
    fsrmi: 'encodeFsrmi',
    fsflags: 'encodeFsflags',
    fsflagsi: 'encodeFsflagsi',
    'vmsge.vx': 'encodeVmsgeVx',
    'vmsgeu.vx': 'encodeVmsgeuVx',
  };
  const eightByte = new Set([
    'encodeLa',
    'encodeLla',
    'encodeLga',
    'encodeCall',
    'encodeTail',
    'encodeJump',
    'encodeVmsgeVx',
    'encodeVmsgeuVx',
  ]);
  const expected = new Map<string, { exportName: string; length: number | 'callable' }>();
  for (const [mnemonic, names] of variants) {
    const exportName = primary[mnemonic] ?? names[0]!;
    expected.set(mnemonic, {
      exportName,
      length: exportName === 'encodeLi' ? 'callable' : eightByte.has(exportName) ? 8 : 4,
    });
  }
  return expected;
};

test('registry exactly covers canonical and primary pseudo source mnemonics', () => {
  const canonicalSource = readFileSync(new URL('./canonical.ts', import.meta.url), 'utf8');
  const expectedCanonical = parseCanonicalSource(canonicalSource);
  assert.equal(expectedCanonical.size, 871, 'canonical source parser drifted');

  for (const [mnemonic, expected] of expectedCanonical) {
    const actual = getEntry(mnemonic);
    assert.equal(actual.encode, canonicalEncoders[expected.exportName], mnemonic);
    assert.equal(actual.instructionSize, expected.length, mnemonic);
  }

  const pseudoSource = readFileSync(new URL('./pseudo.ts', import.meta.url), 'utf8');
  const { variants, exportCount } = parsePseudoSource(pseudoSource);
  assert.equal(exportCount, 104, 'pseudo source parser drifted');

  const expectedPseudo = expectedPseudoEntries(variants);
  assert.equal(expectedPseudo.size, 104);

  for (const [mnemonic, expected] of expectedPseudo) {
    const actual = getEntry(mnemonic);
    assert.equal(actual.encode, pseudoEncoders[expected.exportName], mnemonic);
    if (expected.length === 'callable') {
      assert.equal(typeof actual.instructionSize, 'function', mnemonic);
    } else {
      assert.equal(actual.instructionSize, expected.length, mnemonic);
    }
  }

  const expectedKeys = new Set([...expectedCanonical.keys(), ...expectedPseudo.keys()]);
  assert.deepEqual([...INSTRUCTION_MAP.keys()].sort(), [...expectedKeys].sort());
  assert.equal(INSTRUCTION_MAP.size, 975);
});

test('li computes length from its encoder arguments at all boundaries', () => {
  const { encode, instructionSize } = getEntry('li');
  assert.equal(encode, pseudo.encodeLi);
  assert.equal(typeof instructionSize, 'function');
  if (typeof instructionSize !== 'function') return;

  const cases: Array<[number | bigint, number]> = [
    [-2049, 44],
    [-2048, 4],
    [2047, 4],
    [2048, 44],
    [0x123456789abcdefn, 44],
    [-0x123456789abcdefn, 44],
    [0x7fffffffffffffffn, 44],
    [-0x8000000000000000n, 44],
    // Unsigned 64-bit maximum normalizes to -1, so sizing and encoding must
    // both report the 4-byte `addi` form.
    [0xffffffffffffffffn, 4],
  ];
  for (const [value, length] of cases) {
    const normalized = BigInt.asIntN(64, BigInt(value));
    const high = Number(BigInt.asUintN(32, normalized >> 32n));
    const low = Number(BigInt.asUintN(32, normalized));
    assert.equal(instructionSize(1, value), length);
    assert.equal(pseudo.encodeLi(1, high, low).length, length);
  }
});
