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

import relocate from '#link/relocate';
import type { InputObject, InputSymbol } from '#link/elf';
import type { SectionPlacement } from '#link/placement';
import type { ResolvedSymbol } from '#link/resolve-symbols';
import type { InputRelocation } from '#relocation';
import {
  R_RISCV_32,
  R_RISCV_64,
  R_RISCV_HI20,
  R_RISCV_LO12_I,
  R_RISCV_LO12_S,
  R_RISCV_PCREL_HI20,
  R_RISCV_PCREL_LO12_I,
} from '#relocation';

const R_RISCV_BRANCH = 16;
const R_RISCV_JAL = 17;

const inputSymbol = (name: string): InputSymbol => ({
  name,
  value: 0n,
  size: 0n,
  binding: 1,
  type: 0,
  sectionIndex: 1,
  sectionName: '.text',
});

/** Apply relocations to one input section placed at 0x1000. */
const runRelocations = (
  data: Uint8Array,
  relocations: readonly InputRelocation[],
  addresses: ReadonlyMap<string, bigint> = new Map([['target', 0x2000n]]),
  symbolNames: readonly string[] = ['target']
): Uint8Array => {
  const object: InputObject = {
    name: 'input.o',
    sections: [
      {
        name: '.text',
        type: 1,
        flags: 6n,
        alignment: 4n,
        data,
        size: BigInt(data.byteLength),
        relocations,
      },
    ],
    symbols: symbolNames.map(inputSymbol),
    flags: 0,
  };
  const placement: SectionPlacement = {
    outputName: '.text',
    address: 0x1000n,
    alignment: 4n,
    size: BigInt(data.byteLength),
    flags: 6n,
    noBits: false,
    inputs: [{ objectName: object.name, sectionName: '.text', offset: 0n }],
  };
  const symbols = new Map<string, ResolvedSymbol>(
    [...addresses].map(([name, address]) => [name, { name, address, global: true, weak: false }])
  );
  const output = relocate([object], [placement], symbols).get('.text');
  assert.ok(output);
  return output;
};

const instruction = (word: number): Uint8Array => {
  const bytes = new Uint8Array(12).fill(0xa5);
  new DataView(bytes.buffer).setUint32(4, word, true);
  return bytes;
};

const patchedWord = (bytes: Uint8Array): number => new DataView(bytes.buffer).getUint32(4, true);

const assertSurroundingBytes = (bytes: Uint8Array): void => {
  assert.deepEqual(bytes.slice(0, 4), Uint8Array.from([0xa5, 0xa5, 0xa5, 0xa5]));
  assert.deepEqual(bytes.slice(8), Uint8Array.from([0xa5, 0xa5, 0xa5, 0xa5]));
};

test('relocate writes absolute 32-bit and 64-bit values without truncating bigint', () => {
  const data32 = new Uint8Array(8).fill(0xa5);
  const result32 = runRelocations(
    data32,
    [{ offset: 4n, type: R_RISCV_32, symbolIndex: 0, addend: 8n }],
    new Map([['target', 0x1234_5678n]])
  );
  assert.deepEqual(result32, Uint8Array.from([0xa5, 0xa5, 0xa5, 0xa5, 0x80, 0x56, 0x34, 0x12]));

  const target = 0x20_0000_0000_0001n;
  const result64 = runRelocations(
    new Uint8Array(8),
    [{ offset: 0n, type: R_RISCV_64, symbolIndex: 0, addend: -1n }],
    new Map([['target', target]])
  );
  assert.equal(new DataView(result64.buffer).getBigUint64(0, true), target - 1n);
});

test('relocate patches branch and jump immediates at their relocation offsets', () => {
  const cases = [
    {
      type: R_RISCV_BRANCH,
      initial: 0x63,
      target: 0x1014n,
      expected: 0x0000_0863,
    },
    {
      type: R_RISCV_JAL,
      initial: 0x6f,
      target: 0x1804n,
      expected: 0x0010_006f,
    },
  ];

  for (const { type, initial, target, expected } of cases) {
    const result = runRelocations(
      instruction(initial),
      [{ offset: 4n, type, symbolIndex: 0, addend: 0n }],
      new Map([['target', target]])
    );
    assert.equal(patchedWord(result), expected);
    assertSurroundingBytes(result);
  }
});

test('relocate patches high and low immediate fields with exact instruction bytes', () => {
  const cases = [
    {
      type: R_RISCV_HI20,
      initial: 0x37,
      target: 0x1234_5800n,
      expected: 0x1234_6037,
    },
    {
      type: R_RISCV_LO12_I,
      initial: 0x0001_0093,
      target: 0x1234_5ffcn,
      expected: 0xffc1_0093,
    },
    {
      type: R_RISCV_LO12_S,
      initial: 0x23,
      target: 0x1234_57bcn,
      expected: 0x7a00_0e23,
    },
  ];

  for (const { type, initial, target, expected } of cases) {
    const result = runRelocations(
      instruction(initial),
      [{ offset: 4n, type, symbolIndex: 0, addend: 0n }],
      new Map([['target', target]])
    );
    assert.equal(patchedWord(result), expected);
    assertSurroundingBytes(result);
  }
});

test('relocate resolves PCREL_LO12 through the HI20 at its referenced address', () => {
  const bytes = new Uint8Array(8);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x97, true); // auipc x1, 0
  view.setUint32(4, 0x0001_0093, true); // addi x1, x2, 0

  const result = runRelocations(
    bytes,
    [
      { offset: 0n, type: R_RISCV_PCREL_HI20, symbolIndex: 0, addend: 0n },
      { offset: 4n, type: R_RISCV_PCREL_LO12_I, symbolIndex: 1, addend: 0n },
    ],
    new Map([
      ['target', 0x2ffcn],
      ['hi_label', 0x1000n],
    ]),
    ['target', 'hi_label']
  );

  // S + A - P = 0x1ffc at the HI20 site: high = 1, low = 0xffc.
  assert.equal(view.getUint32(0, true), 0x97); // Source remains unchanged.
  const output = new DataView(result.buffer);
  assert.equal(output.getUint32(0, true), 0x0000_1097);
  assert.equal(output.getUint32(4, true), 0xffc1_0093);
});

test('relocate rejects unpaired PC-relative low relocations and unsupported types', () => {
  assert.throws(
    () =>
      runRelocations(instruction(0x93), [
        { offset: 4n, type: R_RISCV_PCREL_LO12_I, symbolIndex: 0, addend: 0n },
      ]),
    /no matching PCREL_HI20/
  );
  assert.throws(
    () =>
      runRelocations(new Uint8Array(4), [{ offset: 0n, type: 999, symbolIndex: 0, addend: 0n }]),
    /Unsupported relocation type 999 in input\.o/
  );
});

test('relocate rejects out-of-range branch and jump targets', () => {
  assert.throws(
    () =>
      runRelocations(
        new Uint8Array(4),
        [{ offset: 0n, type: R_RISCV_BRANCH, symbolIndex: 0, addend: 0n }],
        new Map([['target', 0x2002n]])
      ),
    /R_RISCV_BRANCH target out of range/
  );
  assert.throws(
    () =>
      runRelocations(
        new Uint8Array(4),
        [{ offset: 0n, type: R_RISCV_JAL, symbolIndex: 0, addend: 0n }],
        new Map([['target', 0x20_0002n]])
      ),
    /R_RISCV_JAL target out of range/
  );
});

test('relocate rejects a relocation beyond its input section', () => {
  assert.throws(
    () =>
      runRelocations(new Uint8Array(4), [
        { offset: 4n, type: R_RISCV_32, symbolIndex: 0, addend: 0n },
      ]),
    /Relocation at offset 4 in input\.o:\.text extends beyond the section\./
  );
});

test('relocate rejects relocations into NOBITS output sections', () => {
  const object: InputObject = {
    name: 'bss.o',
    sections: [
      {
        name: '.bss',
        type: 8,
        flags: 3n,
        alignment: 4n,
        data: new Uint8Array(),
        size: 4n,
        relocations: [{ offset: 0n, type: R_RISCV_32, symbolIndex: 0, addend: 0n }],
      },
    ],
    symbols: [inputSymbol('target')],
    flags: 0,
  };
  const placement: SectionPlacement = {
    outputName: '.bss',
    address: 0x2000n,
    alignment: 4n,
    size: 4n,
    flags: 3n,
    noBits: true,
    inputs: [{ objectName: 'bss.o', sectionName: '.bss', offset: 0n }],
  };

  assert.throws(
    () => relocate([object], [placement], new Map()),
    /Relocation into NOBITS output section "\.bss"/
  );
});

test('relocate resolves a local symbol from its placed section, not the global table', () => {
  const object: InputObject = {
    name: 'local.o',
    sections: [
      {
        name: '.data',
        type: 1,
        flags: 3n,
        alignment: 8n,
        data: new Uint8Array(8),
        size: 8n,
        relocations: [{ offset: 0n, type: R_RISCV_32, symbolIndex: 1, addend: 0n }],
      },
    ],
    symbols: [
      { name: '', value: 0n, size: 0n, binding: 0, type: 0, sectionIndex: 0, sectionName: null },
      {
        name: 'target',
        value: 4n,
        size: 0n,
        binding: 0,
        type: 0,
        sectionIndex: 1,
        sectionName: '.data',
      },
    ],
    flags: 0,
  };
  const placement: SectionPlacement = {
    outputName: '.data',
    address: 0x2000n,
    alignment: 8n,
    size: 8n,
    flags: 3n,
    noBits: false,
    inputs: [{ objectName: 'local.o', sectionName: '.data', offset: 0n }],
  };

  // Locals are never exported through the cross-object table, so an empty map
  // must still resolve `target` to its placed section address plus its value.
  const output = relocate([object], [placement], new Map()).get('.data');

  assert.ok(output);
  assert.equal(
    new DataView(output.buffer, output.byteOffset, output.byteLength).getUint32(0, true),
    0x2004
  );
});
