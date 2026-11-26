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
const ESCAPES: Readonly<Record<string, string>> = {
  a: '\x07',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  '\\': '\\',
  '"': '"',
  "'": "'",
};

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
    const expanded = ESCAPES[escape];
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
