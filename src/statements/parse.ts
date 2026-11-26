// Streaming source parser.  `statements` turns a stream of source lines into a
// stream of source statements.  It knows only what a statement says, not where it
// goes: no section tracking, no address arithmetic, no instruction encoding.
// Those belong to later stages.
//
// Every input line carries the file it came from and its line number in it,
// and every statement carries the location of the line it starts on.  That makes
// diagnostics point at a real file:line even when the input interleaves several
// files.
//
// Supported statement forms:
//   - instructions and pseudo-instructions, validated against INSTRUCTION_MAP,
//     with each operand classified as a register, a number, or an address
//   - assembler directives, validated against KNOWN_DIRECTIVES
//   - label definitions, named (`loop:`) or numeric local (`1:`), referenced
//     elsewhere as `1b` and `1f`
//   - `;` separating several statements on one line
//   - a trailing `\` continuing a statement onto the next line
//
// Anything else is rejected rather than forwarded, because a statement whose
// meaning we cannot implement produces a plausible-looking object that is quietly
// wrong.  Symbol assignments (`SIZE = 64`) would need gas's expression grammar;
// `.if` and `.macro` would change which statements exist at all.
//
// A label-only line produces no statement of its own.  Its labels accumulate and
// attach to the next directive or instruction, because several labels stacked
// above one statement all resolve to its address.
//
// Casing is normalized where the language is case-insensitive: mnemonics and
// directive names are folded to lower case.  Label names and arguments are left
// exactly as written, because symbols are case-sensitive and telling a register
// from a symbol requires the instruction table.

/* oxlint-disable func-style -- Async generators cannot be written as arrow functions. */

// The entry point of the statements package: a streaming parser that turns raw
// source lines into statements.  Each line carries its file and line number, and
// each statement carries the location it starts on, so diagnostics can point at
// a real file:line.

import { parseDirective } from '#statements/directives';
import type { DirectiveStatement } from '#statements/directives';
import { extractLabels, TOKEN_PATTERN } from '#statements/labels';
import { parseInstruction } from '#statements/instructions';
import type { InstructionStatement } from '#statements/instructions';
import { splitArgs, splitOutsideQuotes, stripComment } from '#utils/string';

/** Where a piece of source came from.  `line` is the line number within `name`,
 * conventionally one-based, and is reported verbatim in diagnostics. */

export type SourceLocation = Readonly<{
  name: string;
  line: number;
}>;

/** One raw source line together with its origin. */

export type SourceLine = Readonly<{
  text: string;
  source: SourceLocation;
}>;

/** Labels with no following statement to attach to. */

export type LabelsStatement = Readonly<{
  kind: null;
  labels: readonly string[];
  source: SourceLocation;
}>;

/** One statement of assembly source, with the labels that precede it. */

export type Statement = InstructionStatement | DirectiveStatement | LabelsStatement;

// A symbol assignment statement: an identifier, a single `=`, then an expression.
// The lookahead rejects `==`, which belongs to an expression rather than a
// statement.  Matched only so it can be reported, never emitted.

const ASSIGNMENT_PATTERN = /^([A-Za-z_.$][A-Za-z0-9_.$]*)\s*=(?!=)\s*(\S.*)$/;

/**
 * Stream assembly source lines as parsed statements.
 *
 * @param lines - Raw source lines in file order, each carrying its origin.
 * @returns Each instruction and directive with its accumulated labels.
 * @throws Error if a label is malformed, a statement is not supported, or the
 * input ends in the middle of a line continuation.
 */

const parse = async function* (lines: AsyncIterable<SourceLine>): AsyncGenerator<Statement> {
  let pending: readonly string[] = [];
  let pendingSource: SourceLocation = { name: '', line: 0 };
  // Set while a trailing `\` carries the statement onto the next physical line.
  let continued = '';
  let continuedSource: SourceLocation = { name: '', line: 0 };

  for await (const line of lines) {
    // A continued statement reports where it began, not where it ended.
    if (continued.length === 0) continuedSource = line.source;
    const trimmed = line.text.trimEnd();
    if (trimmed.endsWith('\\')) {
      continued += `${trimmed.slice(0, -1)} `;
      continue;
    }
    const text = continued + line.text;
    continued = '';

    for (const fragment of splitOutsideQuotes(stripComment(text).trim(), ';')) {
      const { labels: defined, rest: remainder } = extractLabels(fragment.trim(), continuedSource);
      if (defined.length > 0) {
        // A fresh array per statement: an emitted statement owns its labels.
        pending = [...pending, ...defined];
        pendingSource = continuedSource;
      }
      const rest = remainder.trim();
      if (rest.length === 0) continue;

      const token = TOKEN_PATTERN.exec(rest)![0];
      const texts = splitArgs(rest.slice(token.length).trim());
      // Every statement on this logical line reports where it started.
      const source = continuedSource;

      if (token.startsWith('.')) {
        yield parseDirective(token, texts, pending, source);
      } else if (ASSIGNMENT_PATTERN.test(rest)) {
        throw new Error(
          `${source.name}:${source.line}: symbol assignment is not supported: "${rest}"`
        );
      } else {
        yield parseInstruction(token, texts, pending, source);
      }
      pending = [];
    }
  }

  if (continued.length > 0) {
    throw new Error(
      `${continuedSource.name}:${continuedSource.line}: unterminated line continuation`
    );
  }

  // Label-only lines at end of input have no following statement to carry them.
  if (pending.length > 0) yield { kind: null, labels: pending, source: pendingSource };
};

export default parse;
