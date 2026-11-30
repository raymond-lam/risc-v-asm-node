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

// Parse assembly source into a stream of statements.  The async generator
// validates labels, resolves sections, computes addresses/sizes, and constructs
// Statement objects by delegating to sibling modules for directive and instruction
// placement.

import {
  parseDirective,
  placeDirective,
  sectionDirectiveTarget,
  assertDirectiveAllowed,
  assertStartAddress,
  ASSIGNMENT_PATTERN,
} from '#parse/directives';
import type { Statement } from '#parse/types';
import { parseInstruction } from '#parse/instructions';
import { assertInstructionAllowed, placeInstruction } from '#parse/placement';
import { extractLabels, TOKEN_PATTERN } from '#parse/labels';
import type { SourceLine, SourceLocation } from '#utils/sourceLine';
import { splitArgs, splitOutsideQuotes, stripComment } from '#utils/string';

// Re-export types needed by consumers of this package.
export { parseOperator } from '#parse/instructions';
export { CSR_NAMES, resolveRegister } from '#parse/registers';
export type { RelocationSpec } from '#relocation';
export type { DirectiveStatement, Statement } from '#parse/types';

// ── The parse generator ────────────────────────────────────────────────────

/**
 * Stream assembly source lines as placed statements.
 *
 * @param lines - Raw source lines in file order, each carrying its origin.
 * @param startAddress - Address assigned to the first `.text` byte.
 * @param allowedExtensions - The -march restriction to enforce, or undefined.
 * @returns Each statement with its labels, position, size, and relocations.
 * @throws Error if a label is malformed or duplicated, a statement is not
 * supported, an address overflows, or the input ends mid-continuation.
 */
const parse = async function* (
  lines: AsyncIterable<SourceLine>,
  startAddress = 0,
  allowedExtensions?: { readonly set: ReadonlySet<string>; readonly isa: string }
): AsyncGenerator<Statement> {
  assertStartAddress(startAddress);

  const cursors = new Map<string, number>([['.text', startAddress]]);
  const defined = new Set<string>();
  let section = '.text';

  let pending: readonly string[] = [];
  let pendingSource: SourceLocation = { name: '', line: 0 };
  let continued = '';
  let continuedSource: SourceLocation = { name: '', line: 0 };

  const cursorOf = (name: string): number => cursors.get(name) ?? 0;

  const advance = (name: string, size: number): void => {
    const next = cursorOf(name) + size;
    if (!Number.isSafeInteger(next)) throw new Error(`Address overflow in section ${name}`);
    cursors.set(name, next);
  };

  const takeLabels = (source: SourceLocation): readonly string[] => {
    const labels = pending;
    for (const label of labels) {
      if (defined.has(label)) {
        throw new Error(`${source.name}:${source.line}: duplicate label "${label}"`);
      }
      defined.add(label);
    }
    pending = [];
    return labels;
  };

  for await (const line of lines) {
    if (continued.length === 0) continuedSource = line.source;
    const trimmed = line.text.trimEnd();
    if (trimmed.endsWith('\\')) {
      continued += `${trimmed.slice(0, -1)} `;
      continue;
    }
    const text = continued + line.text;
    continued = '';

    for (const fragment of splitOutsideQuotes(stripComment(text).trim(), ';')) {
      const { labels: definedLabels, rest: remainder } = extractLabels(
        fragment.trim(),
        continuedSource
      );
      if (definedLabels.length > 0) {
        pending = [...pending, ...definedLabels];
        pendingSource = continuedSource;
      }
      const rest = remainder.trim();
      if (rest.length === 0) continue;

      const token = TOKEN_PATTERN.exec(rest)![0];
      const texts = splitArgs(rest.slice(token.length).trim());
      const source = continuedSource;

      if (token.startsWith('.')) {
        const directive = parseDirective(token, texts, source);
        section = sectionDirectiveTarget(directive) ?? section;
        assertDirectiveAllowed(directive.name, section, source);
        const statement = placeDirective(
          directive,
          takeLabels(source),
          source,
          section,
          cursorOf(section)
        );
        yield statement;
        advance(section, statement.size);
        continue;
      }

      if (ASSIGNMENT_PATTERN.test(rest)) {
        throw new Error(
          `${source.name}:${source.line}: symbol assignment is not supported: "${rest}"`
        );
      }

      assertInstructionAllowed(section, source);
      const instruction = parseInstruction(token, texts, source, allowedExtensions);
      const statement = placeInstruction(
        instruction,
        takeLabels(source),
        source,
        section,
        cursorOf(section)
      );
      yield statement;
      advance(section, statement.size);
    }
  }

  if (continued.length > 0) {
    throw new Error(
      `${continuedSource.name}:${continuedSource.line}: unterminated line continuation`
    );
  }

  if (pending.length > 0) {
    const labels = takeLabels(pendingSource);
    yield {
      kind: null,
      labels,
      source: pendingSource,
      section,
      address: cursorOf(section),
      size: 0,
      alignment: 0,
      relocations: [],
      compressed: false,
    };
  }
};

export default parse;
export { parse };
