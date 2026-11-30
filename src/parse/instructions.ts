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

// Instruction source parsing.  This module turns operand text into semantic
// registers, integer literals, and address expressions.  It also selects the
// registry signature that describes those operands; placement and encoding live
// elsewhere.

import { INSTRUCTION_MAP } from '#instructions';
import { missingExtension } from '#march';
import type { InstructionSignature } from '#instructions';
import { isRegisterText } from '#parse/registers';
import { parseIntegerLiteral } from '#utils/integer';
import { SYMBOL_OFFSET_PATTERN, SYMBOL_PATTERN } from '#parse/labels';
import type { SourceLocation } from '#utils/sourceLine';

// ── Operand & instruction statement model ────────────────────────────────────

/** A register operand.  Only the spelling is recorded; encoding resolves the number. */
type RegisterOperand = Readonly<{
  type: 'register';
  /** As written, for example `a0` or `X10`. */
  name: string;
}>;

/** An integer literal operand. */
type NumberOperand = Readonly<{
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
type AddressOperand = Readonly<{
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

/**
 * One operand of an instruction: what it denotes, plus the exact text it was
 * written as.  Keeping the text avoids reconstructing it later, which loses
 * spelling such as `0x10` and any sign the reconstruction forgets.
 */
type Operand = Readonly<{ text: string }> & (RegisterOperand | NumberOperand | AddressOperand);

/** An instruction statement. */
export type InstructionStatement = Readonly<{
  kind: 'instruction';
  /** Lowercased: RISC-V mnemonics are case-insensitive. */
  mnemonic: string;
  operands: readonly Operand[];
  /** Registry signature selected from the source operand count and shapes. */
  signature: InstructionSignature;
  /** Operand texts with symbol references replaced by zero, for the encoder. */
  modifiedOperands: readonly string[];
  /** Symbols named by operands that need a relocation. */
  references: readonly string[];
}>;

// ── Internal types ───────────────────────────────────────────────────────────

/** One parsed relocation operator and its inner expression. */
type ParsedOperator = Readonly<{
  operator: string;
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
  const operator = match[1]!.toLowerCase();
  return { operator, inner: match[2]!.trim() };
};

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
  if (isRegisterText(text)) return { text, type: 'register', name: text };

  const value = parseIntegerLiteral(text);
  if (value !== null) return { text, type: 'number', value };

  return { text, ...parseAddress(text, source) };
};

/**
 * Parse one instruction statement, validating its mnemonic.
 *
 * @param token - Mnemonic as written, including its original casing.
 * @param texts - Raw operand texts.
 * @param source - Location of the line the statement starts on.
 * @param allowedExtensions - The -march restriction to enforce, or undefined.
 * @returns The parsed instruction statement.
 * @throws Error if the mnemonic is unknown or an operand is unsupported.
 */

export const parseInstruction = (
  token: string,
  texts: readonly string[],
  source: SourceLocation,
  allowedExtensions?: { readonly set: ReadonlySet<string>; readonly isa: string }
): Omit<InstructionStatement, 'modifiedOperands' | 'references' | 'signature'> => {
  const mnemonic = token.toLowerCase();
  const entry = INSTRUCTION_MAP.get(mnemonic);
  if (entry === undefined) {
    throw new Error(`${source.name}:${source.line}: unknown mnemonic "${token}"`);
  }
  if (allowedExtensions) {
    const missing = missingExtension(entry.requires, allowedExtensions.set);
    if (missing !== null) {
      throw new Error(
        `Instruction "${mnemonic}" at line ${source.line} requires extension "${missing}" ` +
          `which is not enabled by -march=${allowedExtensions.isa}`
      );
    }
  }
  return {
    kind: 'instruction',
    mnemonic,
    operands: texts.map((text) => parseOperand(text, source)),
  };
};

/**
 * Determine whether one operand text can be read as a signature operand type.
 * A register spelling is never a number or address; every other spelling is
 * eligible for those operand meanings.
 */
const isCompatibleOperand = (
  type: InstructionSignature['sourceSignature'][number],
  text: string
): boolean => {
  const isRegister = isRegisterText(text);
  return type === 'register' ? isRegister : !isRegister;
};

/**
 * Select the signature variant matching the source operands.
 *
 * Candidates are narrowed by operand count and then operand shape.  The first
 * arity match is retained as a fallback so the caller can report an operand
 * error rather than silently accepting an unrelated signature.
 *
 * @param signatures - Signature variants of one mnemonic.
 * @param operands - Raw source operand texts.
 * @returns The selected signature, or undefined when no arity matches.
 */
export const selectSignature = (
  signatures: readonly InstructionSignature[],
  operands: readonly string[]
): InstructionSignature | undefined => {
  const candidates = signatures.filter((s) => s.sourceSignature.length === operands.length);
  return (
    candidates.find((s) =>
      s.sourceSignature.every((type, index) => isCompatibleOperand(type, operands[index]!))
    ) ?? candidates[0]
  );
};
