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

// Match a complete optionally signed decimal, hex, binary, or octal literal.
// Digit runs may contain underscore separators; no whitespace or other text is allowed.
const INTEGER_LITERAL = /^[+-]?(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[0-9][0-9_]*)$/;

/**
 * Parse a decimal, hexadecimal, binary, or octal integer literal.
 *
 * @param text - Literal text with an optional sign and underscore separators.
 * @returns The parsed BigInt, or `null` when the text is not an integer literal.
 */
export const parseIntegerLiteral = (text: string): bigint | null => {
  if (!INTEGER_LITERAL.test(text)) return null;
  try {
    const normalized = text.replaceAll('_', '');
    const magnitude = BigInt(normalized.replace(/^[+-]/, ''));
    return normalized.startsWith('-') ? -magnitude : magnitude;
  } catch {
    return null;
  }
};

/**
 * Convert a BigInt to a nonnegative safe integer.
 *
 * @param value - BigInt value to convert.
 * @param description - Human-readable option name used in error messages.
 * @returns The value as a JavaScript safe integer.
 * @throws Error if the value is negative or outside the safe-integer range.
 */
export const safeInteger = (value: bigint, description: string): number => {
  const converted = Number(value);
  if (!Number.isSafeInteger(converted) || BigInt(converted) !== value || converted < 0) {
    throw new Error(`${description} must be a nonnegative safe integer, got ${value}`);
  }
  return converted;
};
