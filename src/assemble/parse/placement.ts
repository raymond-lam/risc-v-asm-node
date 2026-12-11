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

// Instruction placement: size, extension validation, symbol references, and
// relocations for a parsed instruction at a known section address.  This module
// does not parse source text into semantic operands; that is instructions.ts.

import { INSTRUCTION_MAP } from '#assemble/instructions';
import type { InstructionSignature } from '#assemble/instructions';
import {
  R_RISCV_HI20,
  R_RISCV_LO12_I,
  R_RISCV_LO12_S,
  R_RISCV_PCREL_HI20,
  R_RISCV_PCREL_LO12_I,
  R_RISCV_PCREL_LO12_S,
} from '#relocation';
import { ADDRESS_PART_RELOCATION } from '#relocation';
import type { RelocationSpec } from '#relocation';
import { parseOperator, selectSignature } from '#assemble/parse/instructions';
import type { InstructionStatement } from '#assemble/parse/instructions';
import type { Statement } from '#assemble/parse/types';
import { isRegisterText } from '#assemble/parse/registers';
import { parseIntegerLiteral } from '#utils/integer';
import type { SourceLocation } from '#assemble/source';

type InstructionEntry = NonNullable<ReturnType<typeof INSTRUCTION_MAP.get>>;

// Match offset(base) where offset may contain parentheses (e.g., %hi(sym)).
const OFFSET_BASE_OPERAND = /^(.*)\(([^()]+)\)$/;

/** Inclusive range of `li` immediates: every signed or unsigned 64-bit value. */
const LI_MIN = -(2n ** 63n);
const LI_MAX = 2n ** 64n - 1n;

/**
 * Immediate-field family of an instruction, used to validate relocation operators.
 * `none` marks an argument that writes no immediate (an address base register).
 */
type ImmediateFormat = 'u' | 'i' | 's' | 'b' | 'j' | 'compressed' | 'none';

/** Field family of each `addressPart` that writes a whole immediate field. */
const ADDRESS_PART_FORMAT: ReadonlyMap<string, ImmediateFormat> = new Map([
  ['offset', 'i'],
  ['offsetHigh', 's'],
  ['offsetLow', 's'],
  ['branchOffsetHigh', 'b'],
  ['branchOffsetLow', 'b'],
  ['jumpOffset', 'j'],
]);

/**
 * Relocation operators: the immediate formats that accept them, the relocation
 * types they may imply, and the format label used in error messages.
 */
const OPERATOR_RULES: ReadonlyMap<
  string,
  Readonly<{ formats: readonly ImmediateFormat[]; relocations: readonly number[]; name: string }>
> = new Map([
  ['hi', { formats: ['u'], relocations: [R_RISCV_HI20], name: 'U-type' }],
  ['pcrel_hi', { formats: ['u'], relocations: [R_RISCV_PCREL_HI20], name: 'U-type' }],
  ['lo', { formats: ['i', 's'], relocations: [R_RISCV_LO12_I, R_RISCV_LO12_S], name: 'I/S-type' }],
  [
    'pcrel_lo',
    {
      formats: ['i', 's'],
      relocations: [R_RISCV_PCREL_LO12_I, R_RISCV_PCREL_LO12_S],
      name: 'I/S-type',
    },
  ],
]);

/**
 * Determine the immediate-field family an encoder argument writes.
 *
 * Address arguments name their field directly; the compressed `c*` parts are
 * everything left over. Number arguments write the instruction's numeric
 * immediate: U-type for `lui`/`auipc`, 12-bit otherwise. Compressed
 * instructions have no relocation-operator fields at all.
 *
 * @param entry - Registry entry of the instruction being placed.
 * @param encArg - Encoder argument whose field is being classified.
 * @param mnemonic - Normalized mnemonic.
 * @returns The immediate format written by that argument.
 */
const immediateFormat = (
  entry: InstructionEntry,
  encArg: InstructionSignature['encoderSignature'][number],
  mnemonic: string
): ImmediateFormat => {
  if (encArg.type === 'address') {
    if (encArg.addressPart === 'base') return 'none';
    return ADDRESS_PART_FORMAT.get(encArg.addressPart) ?? 'compressed';
  }
  if (encArg.type === 'number' || encArg.type === 'numberPart') {
    if (entry.instructionSize === 2) return 'compressed';
    return mnemonic === 'lui' || mnemonic === 'auipc' ? 'u' : 'i';
  }
  return 'none';
};

/**
 * Resolve an instruction's byte length, including variable-length pseudo-instructions.
 *
 * @param instruction - Parsed instruction metadata.
 * @param mnemonic - Normalized mnemonic used in error messages.
 * @param written - Source spelling of the mnemonic.
 * @param operands - Trimmed operand texts.
 * @param lineNumber - One-based source line used in error messages.
 * @returns The encoded instruction length in bytes.
 * @throws Error if a variable-length instruction has invalid operands.
 */
const resolveInstructionSize = (
  instruction: InstructionEntry,
  mnemonic: string,
  written: string,
  operands: readonly string[],
  lineNumber: number
): number => {
  if (typeof instruction.instructionSize !== 'function') {
    return instruction.instructionSize;
  }

  if (mnemonic !== 'li') {
    throw new Error(`Cannot compute variable length for "${written}" at line ${lineNumber}`);
  }
  const literal = operands[1];
  if (!literal) {
    throw new Error(`Missing li immediate at line ${lineNumber}`);
  }
  const value = parseIntegerLiteral(literal);
  if (value === null) {
    throw new Error(
      `li length at line ${lineNumber} requires a numeric constant, got "${literal}"`
    );
  }
  if (value < LI_MIN || value > LI_MAX) {
    throw new Error(`li immediate ${literal} at line ${lineNumber} is outside the 64-bit range`);
  }
  return instruction.instructionSize(0, value);
};

/**
 * Split an `offset(base)` operand, but only when the parenthesized part is a
 * register.
 *
 * A bare relocation operator such as `%lo(sym)` also ends in `)`, yet its
 * parenthesized part names a symbol, not a base register; splitting it would
 * turn the operator itself into a symbol named `%lo`.
 *
 * @param text - Operand text such as `8(x2)`, `%lo(sym)`, or `%lo(sym)(x2)`.
 * @returns The offset and base texts, or null when there is no register base.
 */
const offsetBaseOperand = (text: string): Readonly<{ offset: string; base: string }> | null => {
  const match = OFFSET_BASE_OPERAND.exec(text);
  if (match === null) return null;
  const base = match[2]!.trim();
  if (!isRegisterText(base)) return null;
  return { offset: match[1]!.trim(), base };
};

/**
 * Whether one operand text denotes a symbol reference.
 *
 * Registers and integer literals are not symbols. In `offset(base)` only the
 * offset can name a symbol, because the base is a register. A relocation
 * operator counts only when its inner expression is not an integer literal.
 *
 * @param text - Operand text.
 * @returns True when the text names a symbol rather than a register or literal.
 */
const isSymbolRef = (text: string): boolean => {
  // In `offset(base)` only the offset can name a symbol; the base is a register.
  const offsetBase = offsetBaseOperand(text);
  const symbolText = (offsetBase ? offsetBase.offset : text).trim();
  if (symbolText.length === 0) return false;
  if (isRegisterText(symbolText)) return false;
  const op = parseOperator(symbolText);
  if (op) return parseIntegerLiteral(op.inner) === null;
  return parseIntegerLiteral(symbolText) === null;
};

/**
 * Extract the operand text that may name a symbol, or null when it cannot.
 *
 * For an `offset(base)` address operand, returns the trimmed offset text, or
 * null when that offset is empty (a register-only operand such as `(sp)` names
 * no symbol). Every other operand is returned as written.
 */
const symbolReferenceText = (
  opText: string,
  encArg: Extract<
    InstructionSignature['encoderSignature'][number],
    { readonly type: 'address' | 'number' }
  >
): string | null => {
  if (encArg.type === 'address') {
    const offsetBase = offsetBaseOperand(opText);
    if (offsetBase) {
      // An empty offset (`(sp)`) names no symbol.
      return offsetBase.offset.length === 0 ? null : offsetBase.offset;
    }
  }
  return opText;
};

/**
 * Assert that a relocation operator is written on an instruction whose immediate
 * field accepts it, and, when a relocation is emitted, that the operator agrees
 * with the relocation type.
 *
 * @param op - Parsed operator.
 * @param format - Immediate format of the argument the operator applies to.
 * @param relocType - Relocation type the argument will emit, or null when the
 * operand is a constant expression and emits none.
 * @param written - Instruction as written, for error messages.
 * @param lineNumber - One-based source line, for error messages.
 * @throws Error if the operator does not fit the field or the relocation type.
 */
const assertValidOperator = (
  op: { operator: string },
  format: ImmediateFormat,
  relocType: number | null,
  written: string,
  lineNumber: number
): void => {
  const rule = OPERATOR_RULES.get(op.operator)!;
  const typeMatches = relocType === null || rule.relocations.includes(relocType);
  if (!rule.formats.includes(format) || !typeMatches) {
    throw new Error(
      `%${op.operator} operator used in non-${rule.name} instruction "${written}" ` +
        `at line ${lineNumber}`
    );
  }
};

/**
 * Replace a symbol-reference value in an address operand with the zero literal,
 * preserving the base register.
 *
 * @param operand - Raw address operand such as `8(x2)` or `target`.
 * @returns The modified operand with any symbol offset replaced by `0`.
 */
const zeroAddressOperand = (operand: string): string => {
  const offsetBase = offsetBaseOperand(operand);
  if (offsetBase) {
    const { offset, base } = offsetBase;
    if (offset.length === 0 || isRegisterText(offset) || parseIntegerLiteral(offset) !== null) {
      return operand;
    }
    return `0(${base})`;
  }
  return '0';
};

/**
 * Relocation implied by a written `%hi`/`%lo`/`%pcrel_*` operator.
 *
 * The field family decides the `_I`/`_S` form, so `%lo` in a load's offset is
 * `R_RISCV_LO12_I` while the same operator in a store's offset is
 * `R_RISCV_LO12_S`. The `%hi` forms are U-type only and never reach here with
 * any other format.
 *
 * @param operator - Operator name without the leading `%`.
 * @param format - Immediate format of the argument the operator applies to.
 * @returns The relocation type the operator implies.
 */
const operatorRelocation = (operator: string, format: ImmediateFormat): number => {
  switch (operator) {
    case 'hi':
      return R_RISCV_HI20;
    case 'pcrel_hi':
      return R_RISCV_PCREL_HI20;
    case 'lo':
      return format === 's' ? R_RISCV_LO12_S : R_RISCV_LO12_I;
    default:
      return format === 's' ? R_RISCV_PCREL_LO12_S : R_RISCV_PCREL_LO12_I;
  }
};

/**
 * Determine the relocation type for one symbol-bearing encoder argument.
 *
 * An explicit `relocationType` wins; otherwise the written operator decides,
 * and failing that the argument's address part, falling back to a
 * mnemonic-based default.
 *
 * @param encArg - Encoder argument being resolved.
 * @param op - Parsed operator, or null when the operand has none.
 * @param format - Immediate format of the argument.
 * @param mnemonic - Lowercased mnemonic.
 * @returns The relocation type the argument emits.
 */
const encoderArgRelocationType = (
  encArg: Extract<
    InstructionSignature['encoderSignature'][number],
    { readonly type: 'address' | 'number' }
  >,
  op: { readonly operator: string } | null,
  format: ImmediateFormat,
  mnemonic: string
): number => {
  if (encArg.relocationType !== undefined) return encArg.relocationType;
  if (op !== null) return operatorRelocation(op.operator, format);
  if (encArg.type === 'address') {
    return ADDRESS_PART_RELOCATION.get(encArg.addressPart) ?? R_RISCV_LO12_I;
  }
  return mnemonic === 'lui' || mnemonic === 'auipc' ? R_RISCV_HI20 : R_RISCV_LO12_I;
};

/**
 * Validate an operator written over a constant, which emits no relocation.
 *
 * @param op - Parsed operator.
 * @param format - Immediate format of the argument.
 * @param written - Instruction as written, for error messages.
 * @param lineNumber - One-based source line, for error messages.
 * @throws Error if the operator does not fit the field, or is PC-relative.
 */
const assertConstantOperator = (
  op: { readonly operator: string; readonly inner: string },
  format: ImmediateFormat,
  written: string,
  lineNumber: number
): void => {
  assertValidOperator(op, format, null, written, lineNumber);
  // A PC-relative operator has no constant value: folding it would ignore the
  // instruction's link-time address and silently assemble the wrong bits.
  if (op.operator === 'pcrel_hi' || op.operator === 'pcrel_lo') {
    throw new Error(
      `%${op.operator} operator requires a symbol, got "${op.inner}" at line ${lineNumber}`
    );
  }
};

/**
 * Resolve the relocation for one encoder argument.
 *
 * @param encArg - Encoder argument being resolved.
 * @param format - Immediate format of the argument.
 * @param opText - Operand text.
 * @param written - Instruction as written, for error messages.
 * @param mnemonic - Lowercased mnemonic.
 * @param lineNumber - Source line for error messages.
 * @returns The relocation type and inner symbol, or null when the operand is
 * not a symbol reference.
 * @throws Error if the operator does not match the relocation type or format.
 */
const resolveEncoderArgRelocation = (
  encArg: Extract<
    InstructionSignature['encoderSignature'][number],
    { readonly type: 'address' | 'number' }
  >,
  format: ImmediateFormat,
  opText: string,
  written: string,
  mnemonic: string,
  lineNumber: number
): { readonly relocType: number; readonly innerSymbol: string } | null => {
  const referenceText = symbolReferenceText(opText, encArg);
  if (referenceText === null) return null;
  const op = parseOperator(referenceText);

  if (!isSymbolRef(referenceText)) {
    // A constant operand may still carry an operator (`%lo(4)`), which must fit
    // the field even though it emits no relocation.
    if (op !== null) assertConstantOperator(op, format, written, lineNumber);
    return null;
  }

  const relocType = encoderArgRelocationType(encArg, op, format, mnemonic);
  if (op !== null) assertValidOperator(op, format, relocType, written, lineNumber);
  return { relocType, innerSymbol: op ? op.inner : referenceText };
};

/**
 * Collect relocation specifications for a single instruction line, along with
 * the operand list with symbol operands replaced by zero placeholders.
 *
 * @param signature - Matching instruction signature.
 * @param operandList - Trimmed operand strings.
 * @param written - Source spelling of the mnemonic.
 * @param mnemonic - Normalized mnemonic.
 * @param lineNumber - Source line for error context.
 * @param locationCounter - Current byte address.
 * @returns The relocation specifications and zero-substituted operands.
 */
const collectRelocationsForLine = (
  entry: InstructionEntry,
  signature: InstructionSignature,
  operandList: readonly string[],
  written: string,
  mnemonic: string,
  lineNumber: number,
  locationCounter: number
): { readonly relocations: RelocationSpec[]; readonly modifiedOperands: readonly string[] } => {
  const relocations: RelocationSpec[] = [];
  const modifiedOperands = operandList.slice();
  // Dedup by (sourceOperand, relocType) so branch offsets (same source, same
  // type) produce one relocation, while PC-relative pseudo-instructions (same
  // source, different types) produce multiple relocations.
  const processedRelocKeys = new Set<string>();
  // Check if this signature is a generated-label pseudo-instruction (la/call/tail).
  const hasGeneratedLabel = signature.encoderSignature.some((e) => e.type === 'generatedLabel');
  let subOffset = 0;
  for (const encArg of signature.encoderSignature) {
    if (encArg.type === 'constant' || encArg.type === 'generatedLabel' || encArg.type === 'csr')
      continue;
    // The base register of offset(base) never names a symbol, even when the
    // offset operand carries an operator: only the offset is relocated.
    if (encArg.type === 'address' && encArg.addressPart === 'base') continue;
    const opIndex = encArg.sourceOperand;
    const opText = operandList[opIndex]!;

    const arg = encArg as Extract<
      InstructionSignature['encoderSignature'][number],
      { readonly type: 'address' | 'number' }
    >;
    const relocation = resolveEncoderArgRelocation(
      arg,
      immediateFormat(entry, encArg, mnemonic),
      opText,
      written,
      mnemonic,
      lineNumber
    );
    if (relocation === null) continue;
    const key = `${opIndex}:${relocation.relocType}`;
    if (processedRelocKeys.has(key)) continue;
    processedRelocKeys.add(key);

    modifiedOperands[opIndex] = arg.type === 'address' ? zeroAddressOperand(opText) : '0';

    // For PCREL_LO12 relocations on generated-label pseudo-instructions, use
    // the generated label instead of the original symbol.
    let symbolName = relocation.innerSymbol;
    if (hasGeneratedLabel) {
      if (
        relocation.relocType === R_RISCV_PCREL_LO12_I ||
        relocation.relocType === R_RISCV_PCREL_LO12_S
      ) {
        symbolName = `.Lpcrel${locationCounter.toString(16)}`;
      }
    }

    relocations.push({
      offset: locationCounter + subOffset,
      section: '.text',
      type: relocation.relocType,
      symbolName,
      addend: 0,
    });
    subOffset += 4;
  }
  return { relocations, modifiedOperands };
};

/**
 * Combine an instruction payload with the position it was assigned.
 *
 * @param instruction - Instruction payload.
 * @param labels - Labels attached to the statement.
 * @param source - Location of the statement.
 * @param section - Section the instruction appears in.
 * @param address - Address of the instruction's first byte.
 * @returns The placed instruction statement.
 * @throws Error if a required extension is missing or an operand is invalid.
 */
export const placeInstruction = (
  instruction: Omit<InstructionStatement, 'modifiedOperands' | 'references' | 'signature'>,
  labels: readonly string[],
  source: SourceLocation,
  section: string,
  address: number
): Statement => {
  const mnemonic = instruction.mnemonic;
  const operands = instruction.operands;
  const line = source.line;

  // parseInstruction already rejected an unknown mnemonic.
  const entry = INSTRUCTION_MAP.get(mnemonic)!;

  const texts = operands.map((operand) => operand.text);
  const signature = selectSignature(entry.signatures, texts);
  if (signature === undefined) {
    throw new Error(`Wrong number of operands for "${mnemonic}" at line ${line}`);
  }
  const size = resolveInstructionSize(entry, mnemonic, mnemonic, texts, line);
  const { relocations: collectedRelocations, modifiedOperands } = collectRelocationsForLine(
    entry,
    signature,
    texts,
    mnemonic,
    mnemonic,
    line,
    address
  );
  const relocations = collectedRelocations.map((relocation) => ({ ...relocation, section }));

  // PC-relative pseudo-instructions reference a synthetic local label at their
  // own address, which must exist as a symbol for the relocation to resolve.
  const generated = relocations
    .map((relocation) => relocation.symbolName)
    .filter((name) => name.startsWith('.Lpcrel'));
  const csrOperands = new Set(
    signature.encoderSignature.filter((arg) => arg.type === 'csr').map((arg) => arg.sourceOperand)
  );

  return {
    ...instruction,
    labels: [...labels, ...generated],
    source,
    section,
    address,
    size,
    signature,
    alignment: 0,
    relocations,
    compressed: size === 2,
    modifiedOperands,
    references: operands.flatMap((operand, index) =>
      !csrOperands.has(index) && operand.type === 'address' && operand.label !== null
        ? [operand.label]
        : []
    ),
  };
};

/**
 * Reject an instruction that cannot appear in the current section.
 *
 * @param section - Section the instruction appears in.
 * @param source - Location of the statement, for error messages.
 * @throws Error if instructions are not allowed in that section.
 */
export const assertInstructionAllowed = (section: string, source: SourceLocation): void => {
  if (section === '.bss') {
    throw new Error(`${source.name}:${source.line}: instructions are not allowed in .bss`);
  }
};
