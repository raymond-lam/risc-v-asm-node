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

// Label definitions and symbol-name recognition.  This module knows what counts
// as a symbol and how to peel leading `name:` labels off a source fragment; it
// does not assign addresses or sections.

import type { SourceLocation } from '#utils/sourceLine';

// Capture one leading label name and consume its colon and surrounding whitespace.
// Names are either numeric local labels (digits only) or identifiers beginning
// with a letter, underscore, dot, or dollar sign.

const LABEL_PATTERN = /^(\d+|[A-Za-z_.$][A-Za-z0-9_.$]*)\s*:\s*/;

// A leading token, used to split a directive name or mnemonic from its operands.

export const TOKEN_PATTERN = /^\S+/;

// A symbol name, including numeric local label references (`1b`, `2f`) and the
// current-location symbol `.`.

export const SYMBOL_PATTERN = /^(?:[A-Za-z_.$][A-Za-z0-9_.$]*|\d+[bf])$/;

// A symbol followed by a constant: `foo+8`, `foo - 4`.

export const SYMBOL_OFFSET_PATTERN = /^([A-Za-z_.$][A-Za-z0-9_.$]*)\s*([+-])\s*(.+)$/;

/**
 * Remove and collect the leading labels of a source fragment.
 *
 * @param text - Trimmed source text whose leading labels should be removed.
 * @param source - Location of the line being parsed, used in error messages.
 * @returns The label names and the remaining text.
 * @throws Error if a label is empty or malformed.
 */

export const extractLabels = (
  text: string,
  source: SourceLocation
): { labels: string[]; rest: string } => {
  const labels: string[] = [];
  let rest = text;
  for (;;) {
    const match = LABEL_PATTERN.exec(rest);
    if (!match) break;
    labels.push(match[1]!);
    rest = rest.slice(match[0].length);
  }

  if (rest.startsWith(':')) {
    throw new Error(`${source.name}:${source.line}: malformed label: empty label`);
  }
  // A trailing colon on the first token means a name that is not a valid label.
  const firstToken = TOKEN_PATTERN.exec(rest)?.[0];
  if (firstToken?.endsWith(':')) {
    throw new Error(`${source.name}:${source.line}: malformed label "${firstToken.slice(0, -1)}"`);
  }
  return { labels, rest };
};
