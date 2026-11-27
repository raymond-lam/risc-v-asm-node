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

/** Relocation operators accepted in instruction operands. */
export type RelocationOperator = 'hi' | 'lo' | 'pcrel_hi' | 'pcrel_lo';

/** One parsed relocation operator and its inner expression. */
export type ParsedOperator = Readonly<{
  operator: RelocationOperator;
  inner: string;
}>;

// Match %hi(symbol), %lo(symbol), %pcrel_hi(symbol), %pcrel_lo(symbol)
// case-insensitively, with no whitespace between the operator and its operand.
const OPERATOR_PATTERN = /^%((?:hi|lo|pcrel_hi|pcrel_lo))\(([^)]+)\)$/i;

/**
 * Parse a `%hi`, `%lo`, `%pcrel_hi`, or `%pcrel_lo` operator.
 *
 * @param text - Operand text that may be a relocation operator.
 * @returns The lowercase operator and trimmed inner expression, or null when
 * the text is not a relocation operator.
 */
export const parseOperator = (text: string): ParsedOperator | null => {
  const match = OPERATOR_PATTERN.exec(text);
  if (!match) return null;
  const operator = match[1]!.toLowerCase() as RelocationOperator;
  return { operator, inner: match[2]!.trim() };
};
