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

import * as canonical from '#assemble/instructions/canonical';
import * as pseudo from '#assemble/instructions/pseudo';
import * as relocations from '#relocation';

export type InstructionSignature = {
  readonly sourceSignature: readonly ('register' | 'number' | 'address' | 'csr')[];
  readonly encoderSignature: readonly (
    | { readonly type: 'constant'; readonly value: number }
    | { readonly type: 'generatedLabel'; readonly sourceOperand: number }
    | { readonly type: 'register'; readonly sourceOperand: number }
    | { readonly type: 'csr'; readonly sourceOperand: number }
    | { readonly type: 'number'; readonly sourceOperand: number; readonly relocationType?: number }
    | {
        readonly type: 'wideNumber';
        readonly sourceOperand: number;
        readonly bits: readonly [number, number];
      }
    | {
        readonly type: 'numberPart';
        readonly sourceOperand: number;
        readonly bits: readonly [number, number];
        readonly signed: boolean;
        readonly nonzero?: boolean;
      }
    | {
        readonly type: 'address';
        readonly sourceOperand: number;
        readonly addressPart:
          | 'base'
          | 'offset'
          | 'offsetHigh'
          | 'offsetLow'
          | 'branchOffsetHigh'
          | 'branchOffsetLow'
          | 'jumpOffset'
          | 'cOffsetHiWord'
          | 'cOffsetLoWord'
          | 'cOffsetHiDouble'
          | 'cOffsetLoDouble'
          | 'cOffsetSpWord'
          | 'cOffsetSpDouble'
          | 'cOffsetSpWordHi'
          | 'cOffsetSpWordLo'
          | 'cOffsetSpDoubleHi'
          | 'cOffsetSpDoubleLo'
          | 'cStackAdjustHi'
          | 'cStackAdjustLo'
          | 'cBranchOffsetHigh'
          | 'cBranchOffsetLow';
        readonly relative: boolean;
        readonly relocationType?: number;
      }
  )[];
};

// Exact signatures are authoritative for flat-supported mnemonics.
// Unsupported entries use mechanical field-level metadata derived from encoder
// parameter names.  Register parameters start with rd/rs/rt/frd/frs/fs1/fs2/fd/vd/vs;
// all others are treated as numbers.

export const INSTRUCTION_MAP: ReadonlyMap<
  string,
  Readonly<{
    readonly requires: readonly string[];
    readonly encode: (...args: number[]) => Uint8Array;
    readonly instructionSize: number | ((rd: number, value: number | bigint) => number);
    readonly signatures: readonly InstructionSignature[];
  }>
> = new Map([
  [
    'lr.d',
    {
      requires: ['a'],
      encode: canonical.encodeLrD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sc.d',
    {
      requires: ['a'],
      encode: canonical.encodeScD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoswap.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmoswapD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoadd.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmoaddD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoxor.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmoxorD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoand.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmoandD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoor.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmoorD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomin.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmominD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomax.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmomaxD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amominu.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmominuD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomaxu.d',
    {
      requires: ['a'],
      encode: canonical.encodeAmomaxuD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.ld',
    {
      requires: ['c'],
      encode: canonical.encodeCLd,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetLoDouble', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetHiDouble', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.sd',
    {
      requires: ['c'],
      encode: canonical.encodeCSd,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetHiDouble', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetLoDouble', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.addiw',
    {
      requires: ['c'],
      encode: canonical.encodeCAddiw,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: true,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: true,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.srli',
    {
      requires: ['c'],
      encode: canonical.encodeCSrli,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: false,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: false,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.srai',
    {
      requires: ['c'],
      encode: canonical.encodeCSrai,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: false,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: false,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.subw',
    {
      requires: ['c'],
      encode: canonical.encodeCSubw,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.addw',
    {
      requires: ['c'],
      encode: canonical.encodeCAddw,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.slli',
    {
      requires: ['c'],
      encode: canonical.encodeCSlli,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: false,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: false,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.ldsp',
    {
      requires: ['c'],
      encode: canonical.encodeCLdsp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'address',
              sourceOperand: 1,
              addressPart: 'cOffsetSpDoubleHi',
              relative: false,
            },
            {
              type: 'address',
              sourceOperand: 1,
              addressPart: 'cOffsetSpDoubleLo',
              relative: false,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.sdsp',
    {
      requires: ['c'],
      encode: canonical.encodeCSdsp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetSpDouble', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.l.d',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtLD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.lu.d',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtLuD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.x.d',
    {
      requires: ['d'],
      encode: canonical.encodeFmvXD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.l',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtDL,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.lu',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtDLu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.d.x',
    {
      requires: ['d'],
      encode: canonical.encodeFmvDX,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.l.s',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtLS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.lu.s',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtLuS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.l',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtSL,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.lu',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtSLu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.wu',
    {
      requires: ['h'],
      encode: canonical.encodeHlvWu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.d',
    {
      requires: ['h'],
      encode: canonical.encodeHlvD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hsv.d',
    {
      requires: ['h'],
      encode: canonical.encodeHsvD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lwu',
    {
      requires: ['i'],
      encode: canonical.encodeLwu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'ld',
    {
      requires: ['i'],
      encode: canonical.encodeLd,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'sd',
    {
      requires: ['i'],
      encode: canonical.encodeSd,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'offsetHigh', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'offsetLow', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'slli',
    {
      requires: ['i'],
      encode: canonical.encodeSlli,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'srli',
    {
      requires: ['i'],
      encode: canonical.encodeSrli,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'srai',
    {
      requires: ['i'],
      encode: canonical.encodeSrai,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'addiw',
    {
      requires: ['i'],
      encode: canonical.encodeAddiw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'slliw',
    {
      requires: ['i'],
      encode: canonical.encodeSlliw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'srliw',
    {
      requires: ['i'],
      encode: canonical.encodeSrliw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sraiw',
    {
      requires: ['i'],
      encode: canonical.encodeSraiw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'addw',
    {
      requires: ['i'],
      encode: canonical.encodeAddw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'subw',
    {
      requires: ['i'],
      encode: canonical.encodeSubw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sllw',
    {
      requires: ['i'],
      encode: canonical.encodeSllw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'srlw',
    {
      requires: ['i'],
      encode: canonical.encodeSrlw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sraw',
    {
      requires: ['i'],
      encode: canonical.encodeSraw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mulw',
    {
      requires: ['m'],
      encode: canonical.encodeMulw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'divw',
    {
      requires: ['m'],
      encode: canonical.encodeDivw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'divuw',
    {
      requires: ['m'],
      encode: canonical.encodeDivuw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'remw',
    {
      requires: ['m'],
      encode: canonical.encodeRemw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'remuw',
    {
      requires: ['m'],
      encode: canonical.encodeRemuw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.l.q',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtLQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.lu.q',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtLuQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.l',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtQL,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.lu',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtQLu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmvh.x.q',
    {
      requires: ['q'],
      encode: canonical.encodeFmvhXQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmvp.q.x',
    {
      requires: ['q'],
      encode: canonical.encodeFmvpQX,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amocas.q',
    {
      requires: ['zacas'],
      encode: canonical.encodeAmocasQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'add.uw',
    {
      requires: ['zba'],
      encode: canonical.encodeAddUw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh1add.uw',
    {
      requires: ['zba'],
      encode: canonical.encodeSh1addUw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh2add.uw',
    {
      requires: ['zba'],
      encode: canonical.encodeSh2addUw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh3add.uw',
    {
      requires: ['zba'],
      encode: canonical.encodeSh3addUw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'slli.uw',
    {
      requires: ['zba'],
      encode: canonical.encodeSlliUw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'clzw',
    {
      requires: ['zbb'],
      encode: canonical.encodeClzw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ctzw',
    {
      requires: ['zbb'],
      encode: canonical.encodeCtzw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cpopw',
    {
      requires: ['zbb'],
      encode: canonical.encodeCpopw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'rolw',
    {
      requires: ['zbb'],
      encode: canonical.encodeRolw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'rorw',
    {
      requires: ['zbb'],
      encode: canonical.encodeRorw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'roriw',
    {
      requires: ['zbb'],
      encode: canonical.encodeRoriw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'rori',
    {
      requires: ['zbb'],
      encode: canonical.encodeRori,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'rev8',
    {
      requires: ['zbb'],
      encode: canonical.encodeRev8,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'packw',
    {
      requires: ['zbkb'],
      encode: canonical.encodePackw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'bclri',
    {
      requires: ['zbs'],
      encode: canonical.encodeBclri,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'bexti',
    {
      requires: ['zbs'],
      encode: canonical.encodeBexti,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'binvi',
    {
      requires: ['zbs'],
      encode: canonical.encodeBinvi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'bseti',
    {
      requires: ['zbs'],
      encode: canonical.encodeBseti,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.zext.w',
    {
      requires: ['zcb'],
      encode: canonical.encodeCZextW,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'fcvt.l.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtLH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.lu.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtLuH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.l',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtHL,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.lu',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtHLu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64dsm',
    {
      requires: ['zknd'],
      encode: canonical.encodeAes64dsm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64ds',
    {
      requires: ['zknd'],
      encode: canonical.encodeAes64ds,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64ks1i',
    {
      requires: ['zknd'],
      encode: canonical.encodeAes64ks1i,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64im',
    {
      requires: ['zknd'],
      encode: canonical.encodeAes64im,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64ks2',
    {
      requires: ['zknd'],
      encode: canonical.encodeAes64ks2,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64esm',
    {
      requires: ['zkne'],
      encode: canonical.encodeAes64esm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'aes64es',
    {
      requires: ['zkne'],
      encode: canonical.encodeAes64es,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha512sum0',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha512sum0,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha512sum1',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha512sum1,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha512sig0',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha512sig0,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha512sig1',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha512sig1,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lr.w',
    {
      requires: ['a'],
      encode: canonical.encodeLrW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sc.w',
    {
      requires: ['a'],
      encode: canonical.encodeScW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoswap.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmoswapW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoadd.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmoaddW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoxor.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmoxorW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoand.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmoandW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoor.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmoorW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomin.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmominW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomax.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmomaxW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amominu.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmominuW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomaxu.w',
    {
      requires: ['a'],
      encode: canonical.encodeAmomaxuW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.addi4spn',
    {
      requires: ['c'],
      encode: canonical.encodeCAddi4spn,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [2, 9] as const,
              signed: false,
              nonzero: true,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.lw',
    {
      requires: ['c'],
      encode: canonical.encodeCLw,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetLoWord', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetHiWord', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.sw',
    {
      requires: ['c'],
      encode: canonical.encodeCSw,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetLoWord', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetHiWord', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.nop',
    {
      requires: ['c'],
      encode: canonical.encodeCNop,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: [] as const,
          encoderSignature: [
            { type: 'constant', value: 0 },
            { type: 'constant', value: 0 },
          ] as const,
        },
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.addi',
    {
      requires: ['c'],
      encode: canonical.encodeCAddi,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: true,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: true,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.li',
    {
      requires: ['c'],
      encode: canonical.encodeCLi,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: true,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: true,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.addi16sp',
    {
      requires: ['c'],
      encode: canonical.encodeCAddi16sp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
        {
          sourceSignature: ['number'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 0, addressPart: 'cStackAdjustHi', relative: false },
            { type: 'address', sourceOperand: 0, addressPart: 'cStackAdjustLo', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.lui',
    {
      requires: ['c'],
      encode: canonical.encodeCLui,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [17, 17] as const,
              signed: true,
              nonzero: true,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [12, 16] as const,
              signed: true,
              nonzero: true,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.andi',
    {
      requires: ['c'],
      encode: canonical.encodeCAndi,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [5, 5] as const,
              signed: true,
            },
            {
              type: 'numberPart',
              sourceOperand: 1,
              bits: [0, 4] as const,
              signed: true,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.sub',
    {
      requires: ['c'],
      encode: canonical.encodeCSub,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.xor',
    {
      requires: ['c'],
      encode: canonical.encodeCXor,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.or',
    {
      requires: ['c'],
      encode: canonical.encodeCOr,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.and',
    {
      requires: ['c'],
      encode: canonical.encodeCAnd,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.j',
    {
      requires: ['c'],
      encode: canonical.encodeCJ,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number'] as const,
          encoderSignature: [{ type: 'number', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.beqz',
    {
      requires: ['c'],
      encode: canonical.encodeCBeqz,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            // encodeCBeqz takes the scattered offset fields low then high.
            { type: 'address', sourceOperand: 1, addressPart: 'cBranchOffsetLow', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'cBranchOffsetHigh', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.bnez',
    {
      requires: ['c'],
      encode: canonical.encodeCBnez,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            // encodeCBnez takes the scattered offset fields low then high.
            { type: 'address', sourceOperand: 1, addressPart: 'cBranchOffsetLow', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'cBranchOffsetHigh', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.lwsp',
    {
      requires: ['c'],
      encode: canonical.encodeCLwsp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetSpWordHi', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetSpWordLo', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.jr',
    {
      requires: ['c'],
      encode: canonical.encodeCJr,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.mv',
    {
      requires: ['c'],
      encode: canonical.encodeCMv,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.ebreak',
    {
      requires: ['c'],
      encode: canonical.encodeCEbreak,
      instructionSize: 2,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'c.jalr',
    {
      requires: ['c'],
      encode: canonical.encodeCJalr,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.add',
    {
      requires: ['c'],
      encode: canonical.encodeCAdd,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.swsp',
    {
      requires: ['c'],
      encode: canonical.encodeCSwsp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetSpWord', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.fld',
    {
      requires: ['d', 'c'],
      encode: canonical.encodeCFld,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetLoDouble', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetHiDouble', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.fsd',
    {
      requires: ['d', 'c'],
      encode: canonical.encodeCFsd,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            // encodeCFsd takes the offset fields low then high, unlike encodeCSd.
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetLoDouble', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetHiDouble', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.fldsp',
    {
      requires: ['d', 'c'],
      encode: canonical.encodeCFldsp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            {
              type: 'address',
              sourceOperand: 1,
              addressPart: 'cOffsetSpDoubleHi',
              relative: false,
            },
            {
              type: 'address',
              sourceOperand: 1,
              addressPart: 'cOffsetSpDoubleLo',
              relative: false,
            },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.fsdsp',
    {
      requires: ['d', 'c'],
      encode: canonical.encodeCFsdsp,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'cOffsetSpDouble', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'fld',
    {
      requires: ['d'],
      encode: canonical.encodeFld,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsd',
    {
      requires: ['d'],
      encode: canonical.encodeFsd,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmadd.d',
    {
      requires: ['d'],
      encode: canonical.encodeFmaddD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmsub.d',
    {
      requires: ['d'],
      encode: canonical.encodeFmsubD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmsub.d',
    {
      requires: ['d'],
      encode: canonical.encodeFnmsubD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmadd.d',
    {
      requires: ['d'],
      encode: canonical.encodeFnmaddD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fadd.d',
    {
      requires: ['d'],
      encode: canonical.encodeFaddD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsub.d',
    {
      requires: ['d'],
      encode: canonical.encodeFsubD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmul.d',
    {
      requires: ['d'],
      encode: canonical.encodeFmulD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fdiv.d',
    {
      requires: ['d'],
      encode: canonical.encodeFdivD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsqrt.d',
    {
      requires: ['d'],
      encode: canonical.encodeFsqrtD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnj.d',
    {
      requires: ['d'],
      encode: canonical.encodeFsgnjD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjn.d',
    {
      requires: ['d'],
      encode: canonical.encodeFsgnjnD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjx.d',
    {
      requires: ['d'],
      encode: canonical.encodeFsgnjxD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmin.d',
    {
      requires: ['d'],
      encode: canonical.encodeFminD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmax.d',
    {
      requires: ['d'],
      encode: canonical.encodeFmaxD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.d',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtSD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.s',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtDS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'feq.d',
    {
      requires: ['d'],
      encode: canonical.encodeFeqD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flt.d',
    {
      requires: ['d'],
      encode: canonical.encodeFltD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fle.d',
    {
      requires: ['d'],
      encode: canonical.encodeFleD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fclass.d',
    {
      requires: ['d'],
      encode: canonical.encodeFclassD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.w.d',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtWD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.wu.d',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtWuD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.w',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtDW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.wu',
    {
      requires: ['d'],
      encode: canonical.encodeFcvtDWu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fli.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFliD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fminm.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFminmD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmaxm.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFmaxmD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fround.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFroundD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'froundnx.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFroundnxD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvtmod.w.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFcvtmodWD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fleq.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFleqD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fltq.d',
    {
      requires: ['d', 'zfa'],
      encode: canonical.encodeFltqD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.h',
    {
      requires: ['d', 'zfhmin'],
      encode: canonical.encodeFcvtDH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.d',
    {
      requires: ['d', 'zfhmin'],
      encode: canonical.encodeFcvtHD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flw',
    {
      requires: ['f'],
      encode: canonical.encodeFlw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsw',
    {
      requires: ['f'],
      encode: canonical.encodeFsw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmadd.s',
    {
      requires: ['f'],
      encode: canonical.encodeFmaddS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmsub.s',
    {
      requires: ['f'],
      encode: canonical.encodeFmsubS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmsub.s',
    {
      requires: ['f'],
      encode: canonical.encodeFnmsubS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmadd.s',
    {
      requires: ['f'],
      encode: canonical.encodeFnmaddS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fadd.s',
    {
      requires: ['f'],
      encode: canonical.encodeFaddS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsub.s',
    {
      requires: ['f'],
      encode: canonical.encodeFsubS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmul.s',
    {
      requires: ['f'],
      encode: canonical.encodeFmulS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fdiv.s',
    {
      requires: ['f'],
      encode: canonical.encodeFdivS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsqrt.s',
    {
      requires: ['f'],
      encode: canonical.encodeFsqrtS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnj.s',
    {
      requires: ['f'],
      encode: canonical.encodeFsgnjS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjn.s',
    {
      requires: ['f'],
      encode: canonical.encodeFsgnjnS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjx.s',
    {
      requires: ['f'],
      encode: canonical.encodeFsgnjxS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmin.s',
    {
      requires: ['f'],
      encode: canonical.encodeFminS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmax.s',
    {
      requires: ['f'],
      encode: canonical.encodeFmaxS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.w.s',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtWS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.wu.s',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtWuS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.x.w',
    {
      requires: ['f'],
      encode: canonical.encodeFmvXW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'feq.s',
    {
      requires: ['f'],
      encode: canonical.encodeFeqS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flt.s',
    {
      requires: ['f'],
      encode: canonical.encodeFltS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fle.s',
    {
      requires: ['f'],
      encode: canonical.encodeFleS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fclass.s',
    {
      requires: ['f'],
      encode: canonical.encodeFclassS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.w',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtSW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.wu',
    {
      requires: ['f'],
      encode: canonical.encodeFcvtSWu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.w.x',
    {
      requires: ['f'],
      encode: canonical.encodeFmvWX,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fli.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFliS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fminm.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFminmS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmaxm.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFmaxmS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fround.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFroundS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'froundnx.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFroundnxS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fleq.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFleqS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fltq.s',
    {
      requires: ['f', 'zfa'],
      encode: canonical.encodeFltqS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hfence.vvma',
    {
      requires: ['h'],
      encode: canonical.encodeHfenceVvma,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hfence.gvma',
    {
      requires: ['h'],
      encode: canonical.encodeHfenceGvma,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.b',
    {
      requires: ['h'],
      encode: canonical.encodeHlvB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.bu',
    {
      requires: ['h'],
      encode: canonical.encodeHlvBu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.h',
    {
      requires: ['h'],
      encode: canonical.encodeHlvH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.hu',
    {
      requires: ['h'],
      encode: canonical.encodeHlvHu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlvx.hu',
    {
      requires: ['h'],
      encode: canonical.encodeHlvxHu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlv.w',
    {
      requires: ['h'],
      encode: canonical.encodeHlvW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hlvx.wu',
    {
      requires: ['h'],
      encode: canonical.encodeHlvxWu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hsv.b',
    {
      requires: ['h'],
      encode: canonical.encodeHsvB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hsv.h',
    {
      requires: ['h'],
      encode: canonical.encodeHsvH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hsv.w',
    {
      requires: ['h'],
      encode: canonical.encodeHsvW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lui',
    {
      requires: ['i'],
      encode: canonical.encodeLui,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'auipc',
    {
      requires: ['i'],
      encode: canonical.encodeAuipc,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'jal',
    {
      requires: ['i'],
      encode: canonical.encodeJal,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['address'] as const,
          encoderSignature: [
            { type: 'constant', value: 1 },
            { type: 'address', sourceOperand: 0, addressPart: 'jumpOffset', relative: true },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'jumpOffset', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'jalr',
    {
      requires: ['i'],
      encode: canonical.encodeJalr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [
            { type: 'constant', value: 1 },
            { type: 'register', sourceOperand: 0 },
            { type: 'constant', value: 0 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'beq',
    {
      requires: ['i'],
      encode: canonical.encodeBeq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bne',
    {
      requires: ['i'],
      encode: canonical.encodeBne,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'blt',
    {
      requires: ['i'],
      encode: canonical.encodeBlt,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bge',
    {
      requires: ['i'],
      encode: canonical.encodeBge,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bltu',
    {
      requires: ['i'],
      encode: canonical.encodeBltu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bgeu',
    {
      requires: ['i'],
      encode: canonical.encodeBgeu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'lb',
    {
      requires: ['i'],
      encode: canonical.encodeLb,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'lh',
    {
      requires: ['i'],
      encode: canonical.encodeLh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'lw',
    {
      requires: ['i'],
      encode: canonical.encodeLw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'lbu',
    {
      requires: ['i'],
      encode: canonical.encodeLbu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'lhu',
    {
      requires: ['i'],
      encode: canonical.encodeLhu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'sb',
    {
      requires: ['i'],
      encode: canonical.encodeSb,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'offsetHigh', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'offsetLow', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh',
    {
      requires: ['i'],
      encode: canonical.encodeSh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'offsetHigh', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'offsetLow', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'sw',
    {
      requires: ['i'],
      encode: canonical.encodeSw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 1, addressPart: 'offsetHigh', relative: false },
            { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'offsetLow', relative: false },
          ] as const,
        },
      ],
    },
  ],
  [
    'addi',
    {
      requires: ['i'],
      encode: canonical.encodeAddi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'slti',
    {
      requires: ['i'],
      encode: canonical.encodeSlti,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sltiu',
    {
      requires: ['i'],
      encode: canonical.encodeSltiu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'xori',
    {
      requires: ['i'],
      encode: canonical.encodeXori,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ori',
    {
      requires: ['i'],
      encode: canonical.encodeOri,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'andi',
    {
      requires: ['i'],
      encode: canonical.encodeAndi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'add',
    {
      requires: ['i'],
      encode: canonical.encodeAdd,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sub',
    {
      requires: ['i'],
      encode: canonical.encodeSub,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sll',
    {
      requires: ['i'],
      encode: canonical.encodeSll,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'slt',
    {
      requires: ['i'],
      encode: canonical.encodeSlt,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sltu',
    {
      requires: ['i'],
      encode: canonical.encodeSltu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'xor',
    {
      requires: ['i'],
      encode: canonical.encodeXor,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'srl',
    {
      requires: ['i'],
      encode: canonical.encodeSrl,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sra',
    {
      requires: ['i'],
      encode: canonical.encodeSra,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'or',
    {
      requires: ['i'],
      encode: canonical.encodeOr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'and',
    {
      requires: ['i'],
      encode: canonical.encodeAnd,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fence',
    {
      requires: ['i'],
      encode: canonical.encodeFence,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: [] as const,
          encoderSignature: [
            { type: 'constant', value: 0 },
            { type: 'constant', value: 15 },
            { type: 'constant', value: 15 },
            { type: 'constant', value: 0 },
            { type: 'constant', value: 0 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ecall',
    {
      requires: ['i'],
      encode: canonical.encodeEcall,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'ebreak',
    {
      requires: ['i'],
      encode: canonical.encodeEbreak,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'mul',
    {
      requires: ['m'],
      encode: canonical.encodeMul,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mulh',
    {
      requires: ['m'],
      encode: canonical.encodeMulh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mulhsu',
    {
      requires: ['m'],
      encode: canonical.encodeMulhsu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mulhu',
    {
      requires: ['m'],
      encode: canonical.encodeMulhu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'div',
    {
      requires: ['m'],
      encode: canonical.encodeDiv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'divu',
    {
      requires: ['m'],
      encode: canonical.encodeDivu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'rem',
    {
      requires: ['m'],
      encode: canonical.encodeRem,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'remu',
    {
      requires: ['m'],
      encode: canonical.encodeRemu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flq',
    {
      requires: ['q'],
      encode: canonical.encodeFlq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsq',
    {
      requires: ['q'],
      encode: canonical.encodeFsq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmadd.q',
    {
      requires: ['q'],
      encode: canonical.encodeFmaddQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmsub.q',
    {
      requires: ['q'],
      encode: canonical.encodeFmsubQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmsub.q',
    {
      requires: ['q'],
      encode: canonical.encodeFnmsubQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmadd.q',
    {
      requires: ['q'],
      encode: canonical.encodeFnmaddQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fadd.q',
    {
      requires: ['q'],
      encode: canonical.encodeFaddQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsub.q',
    {
      requires: ['q'],
      encode: canonical.encodeFsubQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmul.q',
    {
      requires: ['q'],
      encode: canonical.encodeFmulQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fdiv.q',
    {
      requires: ['q'],
      encode: canonical.encodeFdivQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsqrt.q',
    {
      requires: ['q'],
      encode: canonical.encodeFsqrtQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnj.q',
    {
      requires: ['q'],
      encode: canonical.encodeFsgnjQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjn.q',
    {
      requires: ['q'],
      encode: canonical.encodeFsgnjnQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjx.q',
    {
      requires: ['q'],
      encode: canonical.encodeFsgnjxQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmin.q',
    {
      requires: ['q'],
      encode: canonical.encodeFminQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmax.q',
    {
      requires: ['q'],
      encode: canonical.encodeFmaxQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.q',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtSQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.s',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtQS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.d.q',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtDQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.d',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtQD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'feq.q',
    {
      requires: ['q'],
      encode: canonical.encodeFeqQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flt.q',
    {
      requires: ['q'],
      encode: canonical.encodeFltQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fle.q',
    {
      requires: ['q'],
      encode: canonical.encodeFleQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fclass.q',
    {
      requires: ['q'],
      encode: canonical.encodeFclassQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.w.q',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtWQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.wu.q',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtWuQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.w',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtQW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.wu',
    {
      requires: ['q'],
      encode: canonical.encodeFcvtQWu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fli.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFliQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fminm.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFminmQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmaxm.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFmaxmQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fround.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFroundQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'froundnx.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFroundnxQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fleq.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFleqQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fltq.q',
    {
      requires: ['q', 'zfa'],
      encode: canonical.encodeFltqQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.q.h',
    {
      requires: ['q', 'zfhmin'],
      encode: canonical.encodeFcvtQH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.q',
    {
      requires: ['q', 'zfhmin'],
      encode: canonical.encodeFcvtHQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sfence.vma',
    {
      requires: ['s'],
      encode: canonical.encodeSfenceVma,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: [] as const,
          encoderSignature: [
            { type: 'constant', value: 0 },
            { type: 'constant', value: 0 },
          ] as const,
        },
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'constant', value: 0 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sret',
    {
      requires: ['s'],
      encode: canonical.encodeSret,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'dret',
    {
      requires: ['sdext'],
      encode: canonical.encodeDret,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'mnret',
    {
      requires: ['smrnmi'],
      encode: canonical.encodeMnret,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'sctrclr',
    {
      requires: ['ssctr'],
      encode: canonical.encodeSctrclr,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'sinval.vma',
    {
      requires: ['svinval'],
      encode: canonical.encodeSinvalVma,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sfence.w.inval',
    {
      requires: ['svinval'],
      encode: canonical.encodeSfenceWInval,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'sfence.inval.ir',
    {
      requires: ['svinval'],
      encode: canonical.encodeSfenceInvalIr,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'hinval.vvma',
    {
      requires: ['svinval', 'h'],
      encode: canonical.encodeHinvalVvma,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'hinval.gvma',
    {
      requires: ['svinval', 'h'],
      encode: canonical.encodeHinvalGvma,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mret',
    {
      requires: ['system'],
      encode: canonical.encodeMret,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'wfi',
    {
      requires: ['system'],
      encode: canonical.encodeWfi,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'vsetivli',
    {
      requires: ['v'],
      encode: canonical.encodeVsetivli,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsetvli',
    {
      requires: ['v'],
      encode: canonical.encodeVsetvli,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsetvl',
    {
      requires: ['v'],
      encode: canonical.encodeVsetvl,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vlm.v',
    {
      requires: ['v'],
      encode: canonical.encodeVlmV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsm.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsmV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vse8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVse8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vse16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVse16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vse32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVse32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vse64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVse64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vluxei8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVluxei8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vluxei16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVluxei16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vluxei32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVluxei32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vluxei64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVluxei64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsuxei8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsuxei8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsuxei16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsuxei16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsuxei32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsuxei32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsuxei64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsuxei64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vlse8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVlse8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vlse16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVlse16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vlse32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVlse32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vlse64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVlse64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsse8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsse8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsse16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsse16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsse32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsse32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsse64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsse64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vloxei8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVloxei8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vloxei16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVloxei16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vloxei32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVloxei32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vloxei64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVloxei64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsoxei8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsoxei8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsoxei16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsoxei16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsoxei32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsoxei32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsoxei64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVsoxei64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle8ff.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle8ffV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle16ff.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle16ffV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle32ff.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle32ffV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vle64ff.v',
    {
      requires: ['v'],
      encode: canonical.encodeVle64ffV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl1re8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl1re8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl1re16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl1re16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl1re32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl1re32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl1re64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl1re64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl2re8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl2re8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl2re16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl2re16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl2re32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl2re32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl2re64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl2re64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl4re8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl4re8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl4re16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl4re16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl4re32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl4re32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl4re64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl4re64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl8re8.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl8re8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl8re16.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl8re16V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl8re32.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl8re32V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl8re64.v',
    {
      requires: ['v'],
      encode: canonical.encodeVl8re64V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vs1r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVs1rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vs2r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVs2rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vs4r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVs4rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vs8r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVs8rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfadd.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfaddVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsub.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfsubVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmin.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfminVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmax.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfmaxVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsgnj.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfsgnjVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsgnjn.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfsgnjnVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsgnjx.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfsgnjxVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfslide1up.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfslide1upVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfslide1down.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfslide1downVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmv.s.f',
    {
      requires: ['v'],
      encode: canonical.encodeVfmvSF,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmerge.vfm',
    {
      requires: ['v'],
      encode: canonical.encodeVfmergeVfm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmv.v.f',
    {
      requires: ['v'],
      encode: canonical.encodeVfmvVF,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfeq.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVmfeqVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfle.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVmfleVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmflt.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVmfltVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfne.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVmfneVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfgt.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVmfgtVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfge.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVmfgeVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfdiv.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfdivVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfrdiv.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfrdivVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmul.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfmulVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfrsub.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfrsubVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmadd.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfmaddVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmadd.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmaddVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmsub.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfmsubVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmsub.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmsubVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmacc.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfmaccVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmacc.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmaccVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmsac.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfmsacVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmsac.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmsacVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwadd.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwaddVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwsub.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwsubVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwadd.wf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwaddWf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwsub.wf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwsubWf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmul.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwmulVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmacc.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwmaccVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwnmacc.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwnmaccVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmsac.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwmsacVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwnmsac.vf',
    {
      requires: ['v'],
      encode: canonical.encodeVfwnmsacVf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfredusum.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVfredusumVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfredosum.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVfredosumVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmin.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfminVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfredmin.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVfredminVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmax.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfmaxVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfredmax.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVfredmaxVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsgnj.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfsgnjVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsgnjn.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfsgnjnVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsgnjx.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfsgnjxVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmv.f.s',
    {
      requires: ['v'],
      encode: canonical.encodeVfmvFS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfeq.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmfeqVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfle.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmfleVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmflt.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmfltVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfne.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmfneVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfdiv.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfdivVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmul.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfmaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfmsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmacc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfmaccVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmacc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmaccVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfmsac.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfmsacVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfnmsac.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfnmsacVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfcvt.xu.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfcvtXuFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfcvt.x.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfcvtXFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfcvt.f.xu.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfcvtFXuV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfcvt.f.x.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfcvtFXV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfcvt.rtz.xu.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfcvtRtzXuFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfcvt.rtz.x.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfcvtRtzXFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.xu.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtXuFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.x.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtXFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.f.xu.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtFXuV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.f.x.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtFXV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.f.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtFFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.rtz.xu.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtRtzXuFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvt.rtz.x.f.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfwcvtRtzXFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.xu.f.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtXuFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.x.f.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtXFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.f.xu.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtFXuW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.f.x.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtFXW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.f.f.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtFFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.rod.f.f.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtRodFFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.rtz.xu.f.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtRtzXuFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvt.rtz.x.f.w',
    {
      requires: ['v'],
      encode: canonical.encodeVfncvtRtzXFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfsqrt.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfsqrtV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfrsqrt7.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfrsqrt7V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfrec7.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfrec7V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfclass.v',
    {
      requires: ['v'],
      encode: canonical.encodeVfclassV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwredusum.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVfwredusumVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwredosum.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVfwredosumVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwadd.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwaddWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwsub.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwsubWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmul.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmacc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwmaccVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwnmacc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwnmaccVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmsac.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwmsacVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwnmsac.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVfwnmsacVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vadd.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVaddVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsub.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsubVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrsub.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVrsubVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vminu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVminuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmin.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVminVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmaxu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmaxuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmax.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmaxVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vand.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVandVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vor.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVorVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vxor.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVxorVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrgather.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVrgatherVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vslideup.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVslideupVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vslidedown.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVslidedownVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vadc.vxm',
    {
      requires: ['v'],
      encode: canonical.encodeVadcVxm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadc.vxm',
    {
      requires: ['v'],
      encode: canonical.encodeVmadcVxm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadc.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmadcVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsbc.vxm',
    {
      requires: ['v'],
      encode: canonical.encodeVsbcVxm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsbc.vxm',
    {
      requires: ['v'],
      encode: canonical.encodeVmsbcVxm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsbc.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsbcVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmerge.vxm',
    {
      requires: ['v'],
      encode: canonical.encodeVmergeVxm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv.v.x',
    {
      requires: ['v'],
      encode: canonical.encodeVmvVX,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmseq.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmseqVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsne.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsneVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsltu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsltuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmslt.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsltVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsleu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsleuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsle.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsleVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgtu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsgtuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgt.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmsgtVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsaddu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsadduVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsadd.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsaddVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssubu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVssubuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssub.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVssubVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsll.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsllVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsmul.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsmulVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsrl.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsrlVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsra.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVsraVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssrl.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVssrlVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssra.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVssraVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnsrl.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVnsrlWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnsra.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVnsraWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnclipu.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVnclipuWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnclip.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVnclipWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vminu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVminuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmin.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVminVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmaxu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmaxuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmax.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmaxVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vand.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVandVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vor.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVorVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vxor.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVxorVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrgather.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVrgatherVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrgatherei16.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVrgatherei16Vv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vadc.vvm',
    {
      requires: ['v'],
      encode: canonical.encodeVadcVvm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadc.vvm',
    {
      requires: ['v'],
      encode: canonical.encodeVmadcVvm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmadcVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsbc.vvm',
    {
      requires: ['v'],
      encode: canonical.encodeVsbcVvm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsbc.vvm',
    {
      requires: ['v'],
      encode: canonical.encodeVmsbcVvm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsbc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmsbcVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmerge.vvm',
    {
      requires: ['v'],
      encode: canonical.encodeVmergeVvm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv.v.v',
    {
      requires: ['v'],
      encode: canonical.encodeVmvVV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmseq.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmseqVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsne.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmsneVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsltu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmsltuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmslt.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmsltVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsleu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmsleuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsle.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmsleVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsaddu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsadduVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssubu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVssubuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVssubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsll.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsllVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsmul.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsrl.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsrlVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsra.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVsraVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssrl.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVssrlVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssra.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVssraVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnsrl.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVnsrlWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnsra.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVnsraWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnclipu.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVnclipuWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnclip.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVnclipWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwredsumu.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVwredsumuVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwredsum.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVwredsumVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vadd.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVaddVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrsub.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVrsubVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vand.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVandVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vor.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVorVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vxor.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVxorVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrgather.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVrgatherVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vslideup.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVslideupVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vslidedown.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVslidedownVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vadc.vim',
    {
      requires: ['v'],
      encode: canonical.encodeVadcVim,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadc.vim',
    {
      requires: ['v'],
      encode: canonical.encodeVmadcVim,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadc.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmadcVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmerge.vim',
    {
      requires: ['v'],
      encode: canonical.encodeVmergeVim,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv.v.i',
    {
      requires: ['v'],
      encode: canonical.encodeVmvVI,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmseq.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmseqVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsne.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmsneVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsleu.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmsleuVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsle.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmsleVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgtu.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmsgtuVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgt.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVmsgtVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsaddu.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVsadduVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsadd.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVsaddVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsll.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVsllVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv1r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVmv1rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv2r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVmv2rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv4r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVmv4rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv8r.v',
    {
      requires: ['v'],
      encode: canonical.encodeVmv8rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsrl.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVsrlVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsra.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVsraVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssrl.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVssrlVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vssra.vi',
    {
      requires: ['v'],
      encode: canonical.encodeVssraVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnsrl.wi',
    {
      requires: ['v'],
      encode: canonical.encodeVnsrlWi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnsra.wi',
    {
      requires: ['v'],
      encode: canonical.encodeVnsraWi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnclipu.wi',
    {
      requires: ['v'],
      encode: canonical.encodeVnclipuWi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnclip.wi',
    {
      requires: ['v'],
      encode: canonical.encodeVnclipWi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredsum.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredsumVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredand.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredandVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredor.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredorVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredxor.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredxorVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredminu.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredminuVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredmin.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredminVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredmaxu.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredmaxuVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vredmax.vs',
    {
      requires: ['v'],
      encode: canonical.encodeVredmaxVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaaddu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVaadduVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVaaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vasubu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVasubuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vasub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVasubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv.x.s',
    {
      requires: ['v'],
      encode: canonical.encodeVmvXS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vzext.vf8',
    {
      requires: ['v'],
      encode: canonical.encodeVzextVf8,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsext.vf8',
    {
      requires: ['v'],
      encode: canonical.encodeVsextVf8,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vzext.vf4',
    {
      requires: ['v'],
      encode: canonical.encodeVzextVf4,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsext.vf4',
    {
      requires: ['v'],
      encode: canonical.encodeVsextVf4,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vzext.vf2',
    {
      requires: ['v'],
      encode: canonical.encodeVzextVf2,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsext.vf2',
    {
      requires: ['v'],
      encode: canonical.encodeVsextVf2,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vcompress.vm',
    {
      requires: ['v'],
      encode: canonical.encodeVcompressVm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmandn.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmandnMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmand.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmandMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmor.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmorMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmxor.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmxorMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmorn.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmornMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmnand.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmnandMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmnor.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmnorMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmxnor.mm',
    {
      requires: ['v'],
      encode: canonical.encodeVmxnorMm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsbf.m',
    {
      requires: ['v'],
      encode: canonical.encodeVmsbfM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsof.m',
    {
      requires: ['v'],
      encode: canonical.encodeVmsofM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsif.m',
    {
      requires: ['v'],
      encode: canonical.encodeVmsifM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'viota.m',
    {
      requires: ['v'],
      encode: canonical.encodeViotaM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vid.v',
    {
      requires: ['v'],
      encode: canonical.encodeVidV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vcpop.m',
    {
      requires: ['v'],
      encode: canonical.encodeVcpopM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfirst.m',
    {
      requires: ['v'],
      encode: canonical.encodeVfirstM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vdivu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVdivuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vdiv.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVdivVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vremu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVremuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrem.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVremVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmulhu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmulhuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmul.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmulhsu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmulhsuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmulh.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmulhVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnmsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVnmsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmacc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVmaccVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnmsac.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVnmsacVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwaddu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwadduVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwadd.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwaddVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsubu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsub.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwaddu.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVwadduWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwadd.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVwaddWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsubu.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubuWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsub.wv',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubWv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmulu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwmuluVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmulsu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwmulsuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmul.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmaccu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmacc.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmaccsu.vv',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccsuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaaddu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVaadduVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaadd.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVaaddVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vasubu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVasubuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vasub.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVasubVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmv.s.x',
    {
      requires: ['v'],
      encode: canonical.encodeVmvSX,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vslide1up.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVslide1upVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vslide1down.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVslide1downVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vdivu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVdivuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vdiv.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVdivVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vremu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVremuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrem.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVremVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmulhu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmulhuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmul.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmulVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmulhsu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmulhsuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmulh.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmulhVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmadd.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmaddVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnmsub.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVnmsubVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmacc.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVmaccVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnmsac.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVnmsacVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwaddu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwadduVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwadd.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwaddVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsubu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsub.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwaddu.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVwadduWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwadd.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVwaddWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsubu.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubuWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsub.wx',
    {
      requires: ['v'],
      encode: canonical.encodeVwsubWx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmulu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmuluVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmulsu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmulsuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmul.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmulVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmaccu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmacc.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmaccus.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccusVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwmaccsu.vx',
    {
      requires: ['v'],
      encode: canonical.encodeVwmaccsuVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoswap.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoswapB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoadd.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoaddB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoxor.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoxorB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoand.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoandB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoor.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoorB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomin.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmominB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomax.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmomaxB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amominu.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmominuB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomaxu.b',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmomaxuB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoswap.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoswapH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoadd.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoaddH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoxor.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoxorH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoand.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoandH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amoor.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmoorH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomin.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmominH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomax.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmomaxH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amominu.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmominuH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amomaxu.h',
    {
      requires: ['zabha'],
      encode: canonical.encodeAmomaxuH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amocas.b',
    {
      requires: ['zabha', 'zacas'],
      encode: canonical.encodeAmocasB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amocas.h',
    {
      requires: ['zabha', 'zacas'],
      encode: canonical.encodeAmocasH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amocas.w',
    {
      requires: ['zacas'],
      encode: canonical.encodeAmocasW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'amocas.d',
    {
      requires: ['zacas'],
      encode: canonical.encodeAmocasD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lb.aq',
    {
      requires: ['zalasr'],
      encode: canonical.encodeLbAq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lh.aq',
    {
      requires: ['zalasr'],
      encode: canonical.encodeLhAq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lw.aq',
    {
      requires: ['zalasr'],
      encode: canonical.encodeLwAq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ld.aq',
    {
      requires: ['zalasr'],
      encode: canonical.encodeLdAq,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sb.rl',
    {
      requires: ['zalasr'],
      encode: canonical.encodeSbRl,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh.rl',
    {
      requires: ['zalasr'],
      encode: canonical.encodeShRl,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sw.rl',
    {
      requires: ['zalasr'],
      encode: canonical.encodeSwRl,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sd.rl',
    {
      requires: ['zalasr'],
      encode: canonical.encodeSdRl,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'wrs.nto',
    {
      requires: ['zawrs'],
      encode: canonical.encodeWrsNto,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'wrs.sto',
    {
      requires: ['zawrs'],
      encode: canonical.encodeWrsSto,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'sh1add',
    {
      requires: ['zba'],
      encode: canonical.encodeSh1add,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh2add',
    {
      requires: ['zba'],
      encode: canonical.encodeSh2add,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sh3add',
    {
      requires: ['zba'],
      encode: canonical.encodeSh3add,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'andn',
    {
      requires: ['zbb'],
      encode: canonical.encodeAndn,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'orn',
    {
      requires: ['zbb'],
      encode: canonical.encodeOrn,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'xnor',
    {
      requires: ['zbb'],
      encode: canonical.encodeXnor,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'clz',
    {
      requires: ['zbb'],
      encode: canonical.encodeClz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ctz',
    {
      requires: ['zbb'],
      encode: canonical.encodeCtz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cpop',
    {
      requires: ['zbb'],
      encode: canonical.encodeCpop,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'max',
    {
      requires: ['zbb'],
      encode: canonical.encodeMax,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'maxu',
    {
      requires: ['zbb'],
      encode: canonical.encodeMaxu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'min',
    {
      requires: ['zbb'],
      encode: canonical.encodeMin,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'minu',
    {
      requires: ['zbb'],
      encode: canonical.encodeMinu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sext.b',
    {
      requires: ['zbb'],
      encode: canonical.encodeSextB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sext.h',
    {
      requires: ['zbb'],
      encode: canonical.encodeSextH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'rol',
    {
      requires: ['zbb'],
      encode: canonical.encodeRol,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ror',
    {
      requires: ['zbb'],
      encode: canonical.encodeRor,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'orc.b',
    {
      requires: ['zbb'],
      encode: canonical.encodeOrcB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'clmul',
    {
      requires: ['zbc'],
      encode: canonical.encodeClmul,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'clmulr',
    {
      requires: ['zbc'],
      encode: canonical.encodeClmulr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'clmulh',
    {
      requires: ['zbc'],
      encode: canonical.encodeClmulh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'pack',
    {
      requires: ['zbkb'],
      encode: canonical.encodePack,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'packh',
    {
      requires: ['zbkb'],
      encode: canonical.encodePackh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'brev8',
    {
      requires: ['zbkb'],
      encode: canonical.encodeBrev8,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'xperm4',
    {
      requires: ['zbkx'],
      encode: canonical.encodeXperm4,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'xperm8',
    {
      requires: ['zbkx'],
      encode: canonical.encodeXperm8,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'bclr',
    {
      requires: ['zbs'],
      encode: canonical.encodeBclr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'bext',
    {
      requires: ['zbs'],
      encode: canonical.encodeBext,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'binv',
    {
      requires: ['zbs'],
      encode: canonical.encodeBinv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'bset',
    {
      requires: ['zbs'],
      encode: canonical.encodeBset,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.lbu',
    {
      requires: ['zcb'],
      encode: canonical.encodeCLbu,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.lhu',
    {
      requires: ['zcb'],
      encode: canonical.encodeCLhu,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.lh',
    {
      requires: ['zcb'],
      encode: canonical.encodeCLh,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.sb',
    {
      requires: ['zcb'],
      encode: canonical.encodeCSb,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.sh',
    {
      requires: ['zcb'],
      encode: canonical.encodeCSh,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.zext.b',
    {
      requires: ['zcb'],
      encode: canonical.encodeCZextB,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.sext.b',
    {
      requires: ['zcb'],
      encode: canonical.encodeCSextB,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.zext.h',
    {
      requires: ['zcb'],
      encode: canonical.encodeCZextH,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.sext.h',
    {
      requires: ['zcb'],
      encode: canonical.encodeCSextH,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.not',
    {
      requires: ['zcb'],
      encode: canonical.encodeCNot,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'c.mul',
    {
      requires: ['zcb'],
      encode: canonical.encodeCMul,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'c.mop.N',
    {
      requires: ['zcmop'],
      encode: canonical.encodeCMopN,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number'] as const,
          encoderSignature: [{ type: 'number', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'cm.push',
    {
      requires: ['zcmp'],
      encode: canonical.encodeCmPush,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cm.pop',
    {
      requires: ['zcmp'],
      encode: canonical.encodeCmPop,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cm.popretz',
    {
      requires: ['zcmp'],
      encode: canonical.encodeCmPopretz,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cm.popret',
    {
      requires: ['zcmp'],
      encode: canonical.encodeCmPopret,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cm.mvsa01',
    {
      requires: ['zcmp'],
      encode: canonical.encodeCmMvsa01,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cm.mva01s',
    {
      requires: ['zcmp'],
      encode: canonical.encodeCmMva01s,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cm.jalt',
    {
      requires: ['zcmt'],
      encode: canonical.encodeCmJalt,
      instructionSize: 2,
      signatures: [
        {
          sourceSignature: ['number'] as const,
          encoderSignature: [{ type: 'number', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'fcvt.bf16.s',
    {
      requires: ['zfbfmin'],
      encode: canonical.encodeFcvtBf16S,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.bf16',
    {
      requires: ['zfbfmin'],
      encode: canonical.encodeFcvtSBf16,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmadd.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFmaddH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmsub.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFmsubH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmsub.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFnmsubH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fnmadd.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFnmaddH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fadd.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFaddH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsub.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFsubH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmul.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFmulH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fdiv.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFdivH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsqrt.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFsqrtH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnj.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFsgnjH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjn.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFsgnjnH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsgnjx.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFsgnjxH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmin.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFminH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmax.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFmaxH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'feq.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFeqH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flt.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFltH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fle.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFleH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fclass.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFclassH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.w.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtWH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.wu.h',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtWuH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.w',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtHW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.wu',
    {
      requires: ['zfh'],
      encode: canonical.encodeFcvtHWu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fli.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFliH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fminm.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFminmH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmaxm.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFmaxmH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fround.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFroundH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'froundnx.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFroundnxH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fleq.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFleqH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fltq.h',
    {
      requires: ['zfh', 'zfa'],
      encode: canonical.encodeFltqH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'flh',
    {
      requires: ['zfhmin'],
      encode: canonical.encodeFlh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsh',
    {
      requires: ['zfhmin'],
      encode: canonical.encodeFsh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.s.h',
    {
      requires: ['zfhmin'],
      encode: canonical.encodeFcvtSH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fcvt.h.s',
    {
      requires: ['zfhmin'],
      encode: canonical.encodeFcvtHS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.x.h',
    {
      requires: ['zfhmin'],
      encode: canonical.encodeFmvXH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.h.x',
    {
      requires: ['zfhmin'],
      encode: canonical.encodeFmvHX,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'cbo.clean',
    {
      requires: ['zicbo'],
      encode: canonical.encodeCboClean,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'cbo.flush',
    {
      requires: ['zicbo'],
      encode: canonical.encodeCboFlush,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'cbo.inval',
    {
      requires: ['zicbo'],
      encode: canonical.encodeCboInval,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'cbo.zero',
    {
      requires: ['zicbo'],
      encode: canonical.encodeCboZero,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'ssamoswap.w',
    {
      requires: ['zicfiss'],
      encode: canonical.encodeSsamoswapW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'ssamoswap.d',
    {
      requires: ['zicfiss'],
      encode: canonical.encodeSsamoswapD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'number', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'czero.eqz',
    {
      requires: ['zicond'],
      encode: canonical.encodeCzeroEqz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'czero.nez',
    {
      requires: ['zicond'],
      encode: canonical.encodeCzeroNez,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrrw',
    {
      requires: ['zicsr'],
      encode: canonical.encodeCsrrw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 2 },
            { type: 'csr', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrrs',
    {
      requires: ['zicsr'],
      encode: canonical.encodeCsrrs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 2 },
            { type: 'csr', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrrc',
    {
      requires: ['zicsr'],
      encode: canonical.encodeCsrrc,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 2 },
            { type: 'csr', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrrwi',
    {
      requires: ['zicsr'],
      encode: canonical.encodeCsrrwi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'csr', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrrsi',
    {
      requires: ['zicsr'],
      encode: canonical.encodeCsrrsi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'csr', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrrci',
    {
      requires: ['zicsr'],
      encode: canonical.encodeCsrrci,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'csr', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fence.i',
    {
      requires: ['zifencei'],
      encode: canonical.encodeFenceI,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: [] as const,
          encoderSignature: [
            { type: 'constant', value: 0 },
            { type: 'constant', value: 0 },
            { type: 'constant', value: 0 },
          ] as const,
        },
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mop.r.N',
    {
      requires: ['zimop'],
      encode: canonical.encodeMopRN,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'mop.rr.N',
    {
      requires: ['zimop'],
      encode: canonical.encodeMopRrN,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha256sum0',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha256sum0,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha256sum1',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha256sum1,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha256sig0',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha256sig0,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sha256sig1',
    {
      requires: ['zknh'],
      encode: canonical.encodeSha256sig1,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sm4ed',
    {
      requires: ['zksed'],
      encode: canonical.encodeSm4ed,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sm4ks',
    {
      requires: ['zksed'],
      encode: canonical.encodeSm4ks,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sm3p0',
    {
      requires: ['zksh'],
      encode: canonical.encodeSm3p0,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sm3p1',
    {
      requires: ['zksh'],
      encode: canonical.encodeSm3p1,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vandn.vv',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVandnVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vandn.vx',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVandnVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vbrev.v',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVbrevV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vbrev8.v',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVbrev8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrev8.v',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVrev8V,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vclz.v',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVclzV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vctz.v',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVctzV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vcpop.v',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVcpopV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrol.vv',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVrolVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vrol.vx',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVrolVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vror.vv',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVrorVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vror.vx',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVrorVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vror.vi',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVrorVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
            { type: 'register', sourceOperand: 4 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsll.vv',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVwsllVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsll.vx',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVwsllVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwsll.vi',
    {
      requires: ['zvbb'],
      encode: canonical.encodeVwsllVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vclmul.vv',
    {
      requires: ['zvbc'],
      encode: canonical.encodeVclmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vclmul.vx',
    {
      requires: ['zvbc'],
      encode: canonical.encodeVclmulVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vclmulh.vv',
    {
      requires: ['zvbc'],
      encode: canonical.encodeVclmulhVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vclmulh.vx',
    {
      requires: ['zvbc'],
      encode: canonical.encodeVclmulhVx,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfncvtbf16.f.f.w',
    {
      requires: ['zvfbfmin'],
      encode: canonical.encodeVfncvtbf16FFW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwcvtbf16.f.f.v',
    {
      requires: ['zvfbfmin'],
      encode: canonical.encodeVfwcvtbf16FFV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmaccbf16.vv',
    {
      requires: ['zvfbfwma'],
      encode: canonical.encodeVfwmaccbf16Vv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfwmaccbf16.vf',
    {
      requires: ['zvfbfwma'],
      encode: canonical.encodeVfwmaccbf16Vf,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['number', 'register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
            { type: 'register', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vgmul.vv',
    {
      requires: ['zvkg'],
      encode: canonical.encodeVgmulVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vghsh.vv',
    {
      requires: ['zvkg'],
      encode: canonical.encodeVghshVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesdf.vv',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesdfVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesdf.vs',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesdfVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesdm.vv',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesdmVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesdm.vs',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesdmVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesef.vv',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesefVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesef.vs',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesefVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesem.vv',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesemVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesem.vs',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaesemVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaesz.vs',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaeszVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaeskf1.vi',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaeskf1Vi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vaeskf2.vi',
    {
      requires: ['zvkned'],
      encode: canonical.encodeVaeskf2Vi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsha2ms.vv',
    {
      requires: ['zvknha'],
      encode: canonical.encodeVsha2msVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsha2ch.vv',
    {
      requires: ['zvknha'],
      encode: canonical.encodeVsha2chVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsha2cl.vv',
    {
      requires: ['zvknha'],
      encode: canonical.encodeVsha2clVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsm4k.vi',
    {
      requires: ['zvksed'],
      encode: canonical.encodeVsm4kVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsm4r.vv',
    {
      requires: ['zvksed'],
      encode: canonical.encodeVsm4rVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsm4r.vs',
    {
      requires: ['zvksed'],
      encode: canonical.encodeVsm4rVs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsm3c.vi',
    {
      requires: ['zvksh'],
      encode: canonical.encodeVsm3cVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vsm3me.vv',
    {
      requires: ['zvksh'],
      encode: canonical.encodeVsm3meVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'nop',
    {
      requires: ['i'],
      encode: pseudo.encodeNop,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'mv',
    {
      requires: ['i'],
      encode: pseudo.encodeMv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'not',
    {
      requires: ['i'],
      encode: pseudo.encodeNot,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'neg',
    {
      requires: ['i'],
      encode: pseudo.encodeNeg,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'negw',
    {
      requires: ['i'],
      encode: pseudo.encodeNegw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sext.w',
    {
      requires: ['i'],
      encode: pseudo.encodeSextW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'zext.b',
    {
      requires: ['i'],
      encode: pseudo.encodeZextB,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'zext.h',
    {
      requires: ['zbkb'],
      encode: pseudo.encodeZextH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'zext.w',
    {
      requires: ['zba'],
      encode: pseudo.encodeZextW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'seqz',
    {
      requires: ['i'],
      encode: pseudo.encodeSeqz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'snez',
    {
      requires: ['i'],
      encode: pseudo.encodeSnez,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sltz',
    {
      requires: ['i'],
      encode: pseudo.encodeSltz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sgtz',
    {
      requires: ['i'],
      encode: pseudo.encodeSgtz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sgt',
    {
      requires: ['i'],
      encode: pseudo.encodeSgt,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'sgtu',
    {
      requires: ['i'],
      encode: pseudo.encodeSgtu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'li',
    {
      requires: ['i'],
      encode: pseudo.encodeLi,
      // Size and encoding must agree on the 64-bit value: `encodeLi` normalizes
      // with `BigInt.asIntN(64)`, so sizing does too.
      instructionSize: (_rd: number, value: number | bigint): number => {
        const normalized = BigInt.asIntN(64, BigInt(value));
        return normalized >= -2048n && normalized <= 2047n ? 4 : 44;
      },
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            // A 64-bit immediate cannot pass through a JavaScript `number`, so
            // `li` reads the operand as a bigint and encodes two 32-bit halves.
            { type: 'wideNumber', sourceOperand: 1, bits: [32, 63] },
            { type: 'wideNumber', sourceOperand: 1, bits: [0, 31] },
          ] as const,
        },
      ],
    },
  ],
  [
    'la',
    {
      requires: ['i'],
      encode: pseudo.encodeLa,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'generatedLabel', sourceOperand: 1 },
            { type: 'number', sourceOperand: 1, relocationType: relocations.R_RISCV_PCREL_HI20 },
            { type: 'number', sourceOperand: 1, relocationType: relocations.R_RISCV_PCREL_LO12_I },
          ] as const,
        },
      ],
    },
  ],
  [
    'lla',
    {
      requires: ['i'],
      encode: pseudo.encodeLla,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'lga',
    {
      requires: ['i'],
      encode: pseudo.encodeLga,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'call',
    {
      requires: ['i'],
      encode: pseudo.encodeCall,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
        {
          sourceSignature: ['address'] as const,
          encoderSignature: [
            { type: 'constant', value: 1 },
            { type: 'generatedLabel', sourceOperand: 0 },
            { type: 'number', sourceOperand: 0, relocationType: relocations.R_RISCV_PCREL_HI20 },
            { type: 'number', sourceOperand: 0, relocationType: relocations.R_RISCV_PCREL_LO12_I },
          ] as const,
        },
      ],
    },
  ],
  [
    'tail',
    {
      requires: ['i'],
      encode: pseudo.encodeTail,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['number', 'number'] as const,
          encoderSignature: [
            { type: 'number', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
        {
          sourceSignature: ['address'] as const,
          encoderSignature: [
            { type: 'generatedLabel', sourceOperand: 0 },
            { type: 'number', sourceOperand: 0, relocationType: relocations.R_RISCV_PCREL_HI20 },
            { type: 'number', sourceOperand: 0, relocationType: relocations.R_RISCV_PCREL_LO12_I },
          ] as const,
        },
      ],
    },
  ],
  [
    'jump',
    {
      requires: ['i'],
      encode: pseudo.encodeJump,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'j',
    {
      requires: ['i'],
      encode: pseudo.encodeJ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['address'] as const,
          encoderSignature: [
            { type: 'address', sourceOperand: 0, addressPart: 'jumpOffset', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'ret',
    {
      requires: ['i'],
      encode: pseudo.encodeRet,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'jr',
    {
      requires: ['i'],
      encode: pseudo.encodeJr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'beqz',
    {
      requires: ['i'],
      encode: pseudo.encodeBeqz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bnez',
    {
      requires: ['i'],
      encode: pseudo.encodeBnez,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'blez',
    {
      requires: ['i'],
      encode: pseudo.encodeBlez,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bgez',
    {
      requires: ['i'],
      encode: pseudo.encodeBgez,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bltz',
    {
      requires: ['i'],
      encode: pseudo.encodeBltz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bgtz',
    {
      requires: ['i'],
      encode: pseudo.encodeBgtz,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 1, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bgt',
    {
      requires: ['i'],
      encode: pseudo.encodeBgt,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'ble',
    {
      requires: ['i'],
      encode: pseudo.encodeBle,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bgtu',
    {
      requires: ['i'],
      encode: pseudo.encodeBgtu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'bleu',
    {
      requires: ['i'],
      encode: pseudo.encodeBleu,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'address'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
            { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.h',
    {
      requires: ['zfh'],
      encode: pseudo.encodeFmvH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.s',
    {
      requires: ['f'],
      encode: pseudo.encodeFmvS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.d',
    {
      requires: ['d'],
      encode: pseudo.encodeFmvD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fmv.q',
    {
      requires: ['q'],
      encode: pseudo.encodeFmvQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fabs.h',
    {
      requires: ['zfh'],
      encode: pseudo.encodeFabsH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fabs.s',
    {
      requires: ['f'],
      encode: pseudo.encodeFabsS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fabs.d',
    {
      requires: ['d'],
      encode: pseudo.encodeFabsD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fabs.q',
    {
      requires: ['q'],
      encode: pseudo.encodeFabsQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fneg.h',
    {
      requires: ['zfh'],
      encode: pseudo.encodeFnegH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fneg.s',
    {
      requires: ['f'],
      encode: pseudo.encodeFnegS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fneg.d',
    {
      requires: ['d'],
      encode: pseudo.encodeFnegD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fneg.q',
    {
      requires: ['q'],
      encode: pseudo.encodeFnegQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fgt.h',
    {
      requires: ['zfh'],
      encode: pseudo.encodeFgtH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fge.h',
    {
      requires: ['zfh'],
      encode: pseudo.encodeFgeH,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fgt.s',
    {
      requires: ['f'],
      encode: pseudo.encodeFgtS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fge.s',
    {
      requires: ['f'],
      encode: pseudo.encodeFgeS,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fgt.d',
    {
      requires: ['d'],
      encode: pseudo.encodeFgtD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fge.d',
    {
      requires: ['d'],
      encode: pseudo.encodeFgeD,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fgt.q',
    {
      requires: ['q'],
      encode: pseudo.encodeFgtQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fge.q',
    {
      requires: ['q'],
      encode: pseudo.encodeFgeQ,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'register', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'pause',
    {
      requires: ['i'],
      encode: pseudo.encodePause,
      instructionSize: 4,
      signatures: [{ sourceSignature: [] as const, encoderSignature: [] as const }],
    },
  ],
  [
    'rdcycle',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeRdcycle,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'rdcycleh',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeRdcycleh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'rdtime',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeRdtime,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'rdtimeh',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeRdtimeh,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'rdinstret',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeRdinstret,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'rdinstreth',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeRdinstreth,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'csrr',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'csr'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'csr', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrw',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrw,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['csr', 'register'] as const,
          encoderSignature: [
            { type: 'csr', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrs',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrs,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['csr', 'register'] as const,
          encoderSignature: [
            { type: 'csr', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrc',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrc,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['csr', 'register'] as const,
          encoderSignature: [
            { type: 'csr', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrwi',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrwi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['csr', 'number'] as const,
          encoderSignature: [
            { type: 'csr', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrsi',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrsi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['csr', 'number'] as const,
          encoderSignature: [
            { type: 'csr', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'csrci',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeCsrci,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['csr', 'number'] as const,
          encoderSignature: [
            { type: 'csr', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'frcsr',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFrcsr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'fscsr',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFscsr,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'frrm',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFrrm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'fsrm',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFsrm,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsrmi',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFsrmi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'frflags',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFrflags,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'fsflags',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFsflags,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'fsflagsi',
    {
      requires: ['zicsr'],
      encode: pseudo.encodeFsflagsi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfneg.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVfnegV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vfabs.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVfabsV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmclr.m',
    {
      requires: ['v'],
      encode: pseudo.encodeVmclrM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'vmfge.vv',
    {
      requires: ['v'],
      encode: pseudo.encodeVmfgeVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmfgt.vv',
    {
      requires: ['v'],
      encode: pseudo.encodeVmfgtVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmmv.m',
    {
      requires: ['v'],
      encode: pseudo.encodeVmmvM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmnot.m',
    {
      requires: ['v'],
      encode: pseudo.encodeVmnotM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmset.m',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsetM,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register'] as const,
          encoderSignature: [{ type: 'register', sourceOperand: 0 }] as const,
        },
      ],
    },
  ],
  [
    'vmsge.vi',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgeVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgeu.vi',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgeuVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsge.vv',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgeVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgeu.vv',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgeuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgt.vv',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgtVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgtu.vv',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgtuVv,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmslt.vi',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsltVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsltu.vi',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsltuVi,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
            { type: 'number', sourceOperand: 3 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vneg.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVnegV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vnot.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVnotV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vncvt.x.x.w',
    {
      requires: ['v'],
      encode: pseudo.encodeVncvtXXW,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwcvt.x.x.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVwcvtXXV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vwcvtu.x.x.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVwcvtuXXV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl1r.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVl1rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl2r.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVl2rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl4r.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVl4rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vl8r.v',
    {
      requires: ['v'],
      encode: pseudo.encodeVl8rV,
      instructionSize: 4,
      signatures: [
        {
          sourceSignature: ['register', 'register'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'register', sourceOperand: 1 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsge.vx',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgeVx,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
  [
    'vmsgeu.vx',
    {
      requires: ['v'],
      encode: pseudo.encodeVmsgeuVx,
      instructionSize: 8,
      signatures: [
        {
          sourceSignature: ['register', 'number', 'number'] as const,
          encoderSignature: [
            { type: 'register', sourceOperand: 0 },
            { type: 'number', sourceOperand: 1 },
            { type: 'number', sourceOperand: 2 },
          ] as const,
        },
      ],
    },
  ],
]);
