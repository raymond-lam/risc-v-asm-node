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
import { ADDRESS_PART_RELOCATION, OPERATOR_RELOCATION } from '#relocation';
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
  return instruction.instructionSize(0, value);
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
  const offsetBase = OFFSET_BASE_OPERAND.exec(text);
  const symbolText = (offsetBase ? offsetBase[1]! : text).trim();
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
    const match = OFFSET_BASE_OPERAND.exec(opText);
    if (match) {
      const offsetText = match[1]!.trim();
      if (offsetText.length === 0) return null; // offset zero, not a symbol reference
      return offsetText;
    }
  }
  return opText;
};

/**
 * Assert that an operator matches the expected relocation type and instruction format.
 */
const assertValidOperator = (
  op: { operator: string } | null,
  relocType: number,
  mnemonic: string,
  written: string,
  lineNumber: number
): void => {
  if (!op) return;
  if (op.operator === 'hi' || op.operator === 'pcrel_hi') {
    const expected = op.operator === 'hi' ? R_RISCV_HI20 : R_RISCV_PCREL_HI20;
    if (relocType !== expected) {
      throw new Error(
        `%${op.operator} operator used in non-U-type instruction "${written}" at line ${lineNumber}`
      );
    }
    return;
  }
  if (op.operator === 'lo' || op.operator === 'pcrel_lo') {
    if (mnemonic === 'lui' || mnemonic === 'auipc') {
      throw new Error(
        `%${op.operator} operator used in U-type instruction "${written}" at line ${lineNumber}`
      );
    }
    const expectedLo = op.operator === 'lo' ? R_RISCV_LO12_I : R_RISCV_PCREL_LO12_I;
    const expectedS = op.operator === 'lo' ? R_RISCV_LO12_S : R_RISCV_PCREL_LO12_S;
    if (relocType !== expectedLo && relocType !== expectedS) {
      throw new Error(
        `%${op.operator} operator used in non-I/S-type instruction "${written}" at line ${lineNumber}`
      );
    }
    return;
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
  const lastOpen = operand.lastIndexOf('(');
  if (lastOpen !== -1 && operand.endsWith(')')) {
    const base = operand.slice(lastOpen + 1, -1).trim();
    const offset = operand.slice(0, lastOpen).trim();
    if (offset.length === 0 || isRegisterText(offset) || parseIntegerLiteral(offset) !== null) {
      return operand;
    }
    return `0(${base})`;
  }
  return '0';
};

/**
 * Resolve the relocation for one encoder argument.
 *
 * The type comes from the encoder argument when it declares one, otherwise from
 * the written `%hi`/`%lo`/`%pcrel_*` operator, otherwise from the argument's
 * address part, falling back to a mnemonic-based default.
 *
 * @param encArg - Encoder argument being resolved.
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
  opText: string,
  written: string,
  mnemonic: string,
  lineNumber: number
): { readonly relocType: number; readonly innerSymbol: string } | null => {
  const referenceText = symbolReferenceText(opText, encArg);
  if (referenceText === null) return null;
  const op = parseOperator(referenceText);
  const innerSymbol = op ? op.inner : referenceText;

  // An explicit relocationType wins; otherwise the operator written in the
  // operand decides, and failing that the encoder argument's address part.
  let relocType = encArg.relocationType;
  if (relocType === undefined && op) {
    const byOperator = OPERATOR_RELOCATION.get(op.operator)!;
    relocType = encArg.type === 'address' ? byOperator.address : byOperator.number;
  }
  if (relocType === undefined && encArg.type === 'address') {
    relocType = ADDRESS_PART_RELOCATION.get(encArg.addressPart) ?? R_RISCV_LO12_I;
  }
  if (relocType === undefined) {
    relocType = mnemonic === 'lui' || mnemonic === 'auipc' ? R_RISCV_HI20 : R_RISCV_LO12_I;
  }

  assertValidOperator(op, relocType, mnemonic, written, lineNumber);
  return { relocType, innerSymbol };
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
    const opIndex = encArg.sourceOperand;
    const opText = operandList[opIndex]!;
    if (!isSymbolRef(opText)) continue;

    const arg = encArg as Extract<
      InstructionSignature['encoderSignature'][number],
      { readonly type: 'address' | 'number' }
    >;
    const relocation = resolveEncoderArgRelocation(arg, opText, written, mnemonic, lineNumber);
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
