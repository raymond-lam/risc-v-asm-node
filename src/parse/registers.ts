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

// Integer-register spellings accepted by the assembler.  The same vocabulary
// is used to classify source operands and to supply encoder register numbers.

const REGISTERS = new Map<string, number>([
  ['zero', 0],
  ['ra', 1],
  ['sp', 2],
  ['gp', 3],
  ['tp', 4],
  ['t0', 5],
  ['t1', 6],
  ['t2', 7],
  ['s0', 8],
  ['fp', 8],
  ['s1', 9],
  ['a0', 10],
  ['a1', 11],
  ['a2', 12],
  ['a3', 13],
  ['a4', 14],
  ['a5', 15],
  ['a6', 16],
  ['a7', 17],
  ['s2', 18],
  ['s3', 19],
  ['s4', 20],
  ['s5', 21],
  ['s6', 22],
  ['s7', 23],
  ['s8', 24],
  ['s9', 25],
  ['s10', 26],
  ['s11', 27],
  ['t3', 28],
  ['t4', 29],
  ['t5', 30],
  ['t6', 31],
]);

/** Match x0 through x31: one digit, 10-29, or 30-31. */
const X_REGISTER = /^x(?:[0-9]|[12][0-9]|3[01])$/;

/**
 * Determine whether text names an integer register or ABI alias.
 *
 * @param text - Potential register spelling.
 * @returns True when the spelling names x0-x31 or a supported ABI alias.
 */
export const isRegisterText = (text: string): boolean => {
  const normalized = text.toLowerCase();
  return X_REGISTER.test(normalized) || REGISTERS.has(normalized);
};

/**
 * Resolve a register spelling to its hardware number.
 *
 * @param text - Register spelling such as `x10`, `a0`, or `sp`.
 * @returns The register number, or zero for an unknown spelling.  Signature
 * selection and source validation reject unknown spellings before encoding.
 */
export const resolveRegister = (text: string): number => {
  const normalized = text.toLowerCase();
  if (X_REGISTER.test(normalized)) return Number(normalized.slice(1));
  return REGISTERS.get(normalized) ?? 0;
};
