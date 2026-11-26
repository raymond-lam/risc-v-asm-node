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

// Label definitions and symbol-name recognition.  This module knows what counts
// as a symbol and how to peel leading `name:` labels off a source fragment; it
// does not assign addresses or sections.

import type { SourceLocation } from '#statements/parse';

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
