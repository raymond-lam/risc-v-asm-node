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

/* oxlint-disable func-style -- Async generators cannot be written as arrow functions. */

// ASCII text helpers shared by the source parser.  Nothing here knows anything
// about assembly: these functions track quote state so that comment markers,
// separators, and commas inside a string literal are left alone, and decode the
// escape sequences a quoted literal may contain.

/**
 * Remove a trailing `#` or `//` comment, ignoring markers inside quoted strings.
 *
 * @param line - Raw source line.
 * @returns The line with any comment removed.
 */
export const stripComment = (line: string): string => {
  let quote: string | null = null;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]!;
    if (quote !== null) {
      // A backslash escapes the next character, including the closing quote.
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '#') return line.slice(0, index);
    else if (char === '/' && line[index + 1] === '/') return line.slice(0, index);
  }
  return line;
};

/**
 * Split `text` on a separator character that appears outside quoted strings.
 *
 * @param text - Text to split.
 * @param separator - Single character to split on.
 * @returns The parts between separators, untrimmed.
 */
export const splitOutsideQuotes = (text: string, separator: string): string[] => {
  const parts: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quote !== null) {
      if (char === '\\') {
        // Keep the escape and the character it protects; neither can end the quote.
        current += char + (text[index + 1] ?? '');
        index += 1;
        continue;
      }
      if (char === quote) quote = null;
      current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === separator) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
};

/**
 * Split a comma-separated list, ignoring commas inside quoted strings.
 *
 * @param text - Comma-separated text, for example the operands after a mnemonic.
 * @returns The trimmed items, or an empty array when there are none.
 */
export const splitArgs = (text: string): readonly string[] =>
  text.length === 0 ? [] : splitOutsideQuotes(text, ',').map((arg) => arg.trim());

// Escape sequences accepted inside a quoted string.  Octal and hex escapes are
// handled separately because they consume a variable number of characters.
const ESCAPES: ReadonlyMap<string, string> = new Map([
  ['a', '\x07'],
  ['b', '\b'],
  ['f', '\f'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
  ['v', '\v'],
  ['\\', '\\'],
  ['"', '"'],
  ["'", "'"],
]);

/**
 * Remove one pair of surrounding double quotes when present.
 *
 * @param text - Operand text that may be quoted.
 * @returns The text without surrounding quotes, or unchanged when unquoted.
 */
export const unquote = (text: string): string =>
  text.length >= 2 && text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1) : text;

/**
 * Decode the escape sequences of a double-quoted string literal.
 *
 * @param literal - Literal text, including its surrounding double quotes.
 * @returns The decoded contents without a terminating NUL, or null when the
 * text is not a double-quoted literal.
 */
export const decodeString = (literal: string): string | null => {
  if (literal.length < 2 || !literal.startsWith('"') || !literal.endsWith('"')) return null;
  const body = literal.slice(1, -1);
  let decoded = '';
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index]!;
    if (char !== '\\') {
      decoded += char;
      continue;
    }
    index += 1;
    const escape = body[index];
    if (escape === undefined) break;
    const expanded = ESCAPES.get(escape);
    if (expanded !== undefined) {
      decoded += expanded;
      continue;
    }
    // Octal escapes run to three digits; hex escapes take one or two.
    const digits = /^[0-7]{1,3}/.exec(body.slice(index));
    if (digits) {
      decoded += String.fromCodePoint(Number.parseInt(digits[0], 8));
      index += digits[0].length - 1;
      continue;
    }
    if (escape === 'x') {
      const hex = /^[0-9a-fA-F]{1,2}/.exec(body.slice(index + 1));
      if (hex) {
        decoded += String.fromCodePoint(Number.parseInt(hex[0], 16));
        index += hex[0].length;
        continue;
      }
    }
    // An unrecognised escape stands for the character itself.
    decoded += escape;
  }
  return decoded;
};
