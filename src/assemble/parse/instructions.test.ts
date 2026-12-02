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

import { selectSignature } from '#assemble/parse/instructions';
import type { InstructionSignature } from '#assemble/instructions';

// ── signature selection ──

const rawNumberSig: InstructionSignature = {
  sourceSignature: ['number', 'number'],
  encoderSignature: [
    { type: 'number', sourceOperand: 0 },
    { type: 'number', sourceOperand: 1 },
  ],
};
const storeSpSig: InstructionSignature = {
  sourceSignature: ['register', 'address'],
  encoderSignature: [
    { type: 'register', sourceOperand: 0 },
    { type: 'address', sourceOperand: 1, addressPart: 'cOffsetSpWord', relative: false },
  ],
};

test('selectSignature prefers the register/address form over the raw number form', () => {
  const selected = selectSignature([rawNumberSig, storeSpSig], ['a0', '4(sp)']);
  assert.strictEqual(selected, storeSpSig);
});

test('selectSignature keeps the raw number form for register-free operands', () => {
  const selected = selectSignature([rawNumberSig, storeSpSig], ['10', '4']);
  assert.strictEqual(selected, rawNumberSig);
});

test('selectSignature treats an offset(base) operand as compatible with address', () => {
  const addressSig: InstructionSignature = {
    sourceSignature: ['address'],
    encoderSignature: [
      { type: 'address', sourceOperand: 0, addressPart: 'offset', relative: false },
    ],
  };
  assert.strictEqual(selectSignature([addressSig], ['4(badreg)']), addressSig);
  assert.strictEqual(selectSignature([addressSig], ['%hi(sym)']), addressSig);
  assert.strictEqual(selectSignature([addressSig], ['sym']), addressSig);
});

test('selectSignature falls back to the first arity match when no shape fits', () => {
  // A register is neither a raw number nor a complete address operand.
  assert.strictEqual(selectSignature([rawNumberSig, storeSpSig], ['a0', 'sp']), rawNumberSig);
});

test('selectSignature returns undefined when no signature has that arity', () => {
  assert.strictEqual(selectSignature([storeSpSig], []), undefined);
  assert.strictEqual(selectSignature([storeSpSig], ['x1']), undefined);
});
