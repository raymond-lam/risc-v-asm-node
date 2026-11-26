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

// Instruction statements: mnemonic validation and operand classification.  Each
// operand is resolved into a register, an integer literal, or an address with
// its symbol, offset, relocation operator, and base register separated.

import { INSTRUCTION_MAP, isRegisterText } from '#instructions';
import { parseIntegerLiteral, parseOperator } from '#parse';
import { SYMBOL_OFFSET_PATTERN, SYMBOL_PATTERN } from '#statements/labels';
import type { SourceLocation } from '#statements/parse';

/** A register operand.  Only the spelling is recorded; encoding resolves the number. */

export type RegisterOperand = Readonly<{
  type: 'register';
  /** As written, for example `a0` or `X10`. */
  name: string;
}>;

/** An integer literal operand. */

export type NumberOperand = Readonly<{
  type: 'number';
  value: bigint;
}>;

/**
 * An address operand: an optional relocation operator, a symbol, a constant
 * offset, and an optional base register.  Covers every shape the assembler
 * accepts where a signature says `address`:
 *
 *   `foo`            label only
 *   `foo+8`          label and offset
 *   `%hi(foo)`       relocation operator over a label
 *   `16(sp)`         offset and base register
 *   `%lo(foo)(sp)`   relocation operator over a label, with a base register
 *   `(sp)`           base register only
 */

export type AddressOperand = Readonly<{
  type: 'address';
  /** Relocation operator without its `%`, or null when none was written. */
  operator: string | null;
  /** Symbol named by the address, or null when it is a bare constant. */
  label: string | null;
  /** Constant byte offset from the label, or the constant itself when there is no label. */
  offset: bigint;
  /** Base register of the `offset(base)` form, or null for a plain address. */
  base: RegisterOperand | null;
}>;

/** One operand of an instruction, classified by what it denotes. */

export type Operand = RegisterOperand | NumberOperand | AddressOperand;

// `offset(base)`: group 1 is the possibly empty offset, group 2 the base text.
// Nested parentheses are rejected, so a `%hi(foo)` operand cannot match this.

const OFFSET_BASE_PATTERN = /^(.*)\(([^()]+)\)$/;

/**
 * Split an address expression into its symbol and constant offset.
 *
 * @param text - Expression text without a base register or operator.
 * @param source - Location used in error messages.
 * @returns The symbol, or null for a bare constant, and the constant offset.
 * @throws Error if the text is not a supported address expression.
 */

const parseAddressExpression = (
  text: string,
  source: SourceLocation
): { label: string | null; offset: bigint } => {
  const trimmed = text.trim();
  if (trimmed.length === 0) return { label: null, offset: 0n };

  const symbolOffset = SYMBOL_OFFSET_PATTERN.exec(trimmed);
  if (symbolOffset) {
    const magnitude = parseIntegerLiteral(symbolOffset[3]!);
    if (magnitude === null) {
      throw new Error(`${source.name}:${source.line}: unsupported address expression "${trimmed}"`);
    }
    const negative = symbolOffset[2] === '-';
    return { label: symbolOffset[1]!, offset: negative ? -magnitude : magnitude };
  }

  if (SYMBOL_PATTERN.test(trimmed)) return { label: trimmed, offset: 0n };

  const value = parseIntegerLiteral(trimmed);
  if (value !== null) return { label: null, offset: value };

  throw new Error(`${source.name}:${source.line}: unsupported address expression "${trimmed}"`);
};

/**
 * Parse an operand that is not a register or a bare integer as an address.
 *
 * @param text - Operand text.
 * @param source - Location used in error messages.
 * @returns The address operand.
 * @throws Error if the base is not a register or the expression is unsupported.
 */

const parseAddress = (text: string, source: SourceLocation): AddressOperand => {
  const operator = parseOperator(text);
  if (operator) {
    const expression = parseAddressExpression(operator.inner, source);
    return { type: 'address', operator: operator.operator, ...expression, base: null };
  }

  const offsetBase = OFFSET_BASE_PATTERN.exec(text);
  if (offsetBase) {
    const baseText = offsetBase[2]!.trim();
    if (!isRegisterText(baseText)) {
      throw new Error(`${source.name}:${source.line}: base "${baseText}" is not a register`);
    }
    const inner = offsetBase[1]!.trim();
    const innerOperator = parseOperator(inner);
    const expression = innerOperator
      ? parseAddressExpression(innerOperator.inner, source)
      : parseAddressExpression(inner, source);
    return {
      type: 'address',
      operator: innerOperator?.operator ?? null,
      ...expression,
      base: { type: 'register', name: baseText },
    };
  }

  return { type: 'address', operator: null, ...parseAddressExpression(text, source), base: null };
};

/**
 * Classify one instruction operand.
 *
 * Shapes are decided in a fixed order: a register spelling, then an integer
 * literal, then everything else as an address.  A bare integer is a number even
 * though some signatures expect an address, because only the instruction's own
 * signature can say which is meant.
 *
 * @param text - Operand text.
 * @param source - Location used in error messages.
 * @returns The classified operand.
 * @throws Error if the operand is an unsupported address expression.
 */

const parseOperand = (text: string, source: SourceLocation): Operand => {
  if (isRegisterText(text)) return { type: 'register', name: text };

  const value = parseIntegerLiteral(text);
  if (value !== null) return { type: 'number', value };

  return parseAddress(text, source);
};

/** An instruction statement. */

export type InstructionStatement = Readonly<{
  kind: 'instruction';
  labels: readonly string[];
  source: SourceLocation;
  /** Lowercased: RISC-V mnemonics are case-insensitive. */
  mnemonic: string;
  operands: readonly Operand[];
}>;

/**
 * Parse one instruction statement, validating its mnemonic.
 *
 * @param token - Mnemonic as written, including its original casing.
 * @param texts - Raw operand texts.
 * @param labels - Labels accumulated for this statement.
 * @param source - Location of the line the statement starts on.
 * @returns The parsed instruction statement.
 * @throws Error if the mnemonic is unknown or an operand is unsupported.
 */

export const parseInstruction = (
  token: string,
  texts: readonly string[],
  labels: readonly string[],
  source: SourceLocation
): InstructionStatement => {
  const mnemonic = token.toLowerCase();
  if (!INSTRUCTION_MAP.has(mnemonic)) {
    throw new Error(`${source.name}:${source.line}: unknown mnemonic "${token}"`);
  }
  return {
    kind: 'instruction',
    labels,
    source,
    mnemonic,
    operands: texts.map((text) => parseOperand(text, source)),
  };
};
