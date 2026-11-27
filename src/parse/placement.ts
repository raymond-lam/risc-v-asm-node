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

import { INSTRUCTION_MAP } from '#instructions';
import type { InstructionSignature } from '#instructions';
import {
  R_RISCV_BRANCH,
  R_RISCV_HI20,
  R_RISCV_JAL,
  R_RISCV_LO12_I,
  R_RISCV_LO12_S,
  R_RISCV_PCREL_HI20,
  R_RISCV_PCREL_LO12_I,
  R_RISCV_PCREL_LO12_S,
} from '#instructions';
import type { Operand } from '#parse/instructions';
import { selectSignature } from '#parse/instructions';
import { parseOperator } from '#parse/operators';
import { isRegisterText } from '#parse/registers';
import type { RelocationSpec } from '#parse/relocation';
import { parseIntegerLiteral } from '#utils/integer';
import type { SourceLocation } from '#utils/sourceLine';

/** What one instruction contributes to its section. */
export type InstructionPlacement = Readonly<{
  size: number;
  signature: InstructionSignature;
  operands: readonly string[];
  modifiedOperands: readonly string[];
  references: readonly string[];
  relocations: readonly RelocationSpec[];
  compressed: boolean;
}>;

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
export const resolveInstructionSize = (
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
 * Names referenced by an instruction's operands.
 *
 * @param operands - Classified operands.
 * @returns The symbol of every address operand that names one.
 */
const isSymbolRef = (text: string): boolean => {
  // In `offset(base)` only the offset can name a symbol; the base is a register.
  const offsetBase = OFFSET_BASE_OPERAND.exec(text);
  const candidate = (offsetBase ? offsetBase[1]! : text).trim();
  if (candidate.length === 0) return false;
  if (isRegisterText(candidate)) return false;
  const op = parseOperator(candidate);
  if (op) return parseIntegerLiteral(op.inner) === null;
  return parseIntegerLiteral(candidate) === null;
};

const collectReferences = (operands: readonly Operand[]): readonly string[] =>
  operands.flatMap((operand) =>
    operand.type === 'address' && operand.label !== null ? [operand.label] : []
  );

/**
 * Extract candidate text from an operand for symbol resolution.
 * For address operands, returns the offset part (trimmed) if non-empty,
 * otherwise null indicating no symbol reference.
 */
const extractCandidateText = (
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
 * Validate that an operator matches the expected relocation type and instruction format.
 */
const validateOperator = (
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
 * Process a single encoder argument that is a symbol reference, returning
 * relocation type and inner symbol name, or null if the operand is not a symbol reference.
 */
// Relocation type implied by a `%hi`/`%lo`/`%pcrel_*` operator.  The `_S` forms
// apply to store-style address args, the `_I` forms to everything else.
const OPERATOR_RELOCATION: Readonly<
  Record<string, { readonly address: number; readonly number: number }>
> = {
  hi: { address: R_RISCV_HI20, number: R_RISCV_HI20 },
  pcrel_hi: { address: R_RISCV_PCREL_HI20, number: R_RISCV_PCREL_HI20 },
  lo: { address: R_RISCV_LO12_S, number: R_RISCV_LO12_I },
  pcrel_lo: { address: R_RISCV_PCREL_LO12_S, number: R_RISCV_PCREL_LO12_I },
};

// Relocation type implied by an encoder argument's address part, when the
// operand itself carries no operator.
const ADDRESS_PART_RELOCATION: Readonly<Record<string, number>> = {
  branchOffsetHigh: R_RISCV_BRANCH,
  branchOffsetLow: R_RISCV_BRANCH,
  cBranchOffsetHigh: R_RISCV_BRANCH,
  cBranchOffsetLow: R_RISCV_BRANCH,
  jumpOffset: R_RISCV_JAL,
  offsetHigh: R_RISCV_LO12_S,
  offsetLow: R_RISCV_LO12_S,
  offset: R_RISCV_LO12_I,
};

const processEncoderArgForRelocation = (
  encArg: Extract<
    InstructionSignature['encoderSignature'][number],
    { readonly type: 'address' | 'number' }
  >,
  opText: string,
  written: string,
  mnemonic: string,
  lineNumber: number
): { readonly relocType: number; readonly innerSymbol: string } | null => {
  const candidateText = extractCandidateText(opText, encArg);
  if (candidateText === null) return null;
  const op = parseOperator(candidateText);
  const innerSymbol = op ? op.inner : candidateText;

  // An explicit relocationType wins; otherwise the operator written in the
  // operand decides, and failing that the encoder argument's address part.
  let relocType = encArg.relocationType;
  if (relocType === undefined && op) {
    const byOperator = OPERATOR_RELOCATION[op.operator]!;
    relocType = encArg.type === 'address' ? byOperator.address : byOperator.number;
  }
  if (relocType === undefined && encArg.type === 'address') {
    relocType = ADDRESS_PART_RELOCATION[encArg.addressPart] ?? R_RISCV_LO12_I;
  }
  if (relocType === undefined) {
    relocType = mnemonic === 'lui' || mnemonic === 'auipc' ? R_RISCV_HI20 : R_RISCV_LO12_I;
  }

  validateOperator(op, relocType, mnemonic, written, lineNumber);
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
    if (encArg.type === 'constant' || encArg.type === 'generatedLabel') continue;
    const opIndex = encArg.sourceOperand;
    const opText = operandList[opIndex]!;
    if (!isSymbolRef(opText)) continue;

    const arg = encArg as Extract<
      InstructionSignature['encoderSignature'][number],
      { readonly type: 'address' | 'number' }
    >;
    const result = processEncoderArgForRelocation(arg, opText, written, mnemonic, lineNumber);
    if (result === null) continue;
    const key = `${opIndex}:${result.relocType}`;
    if (processedRelocKeys.has(key)) continue;
    processedRelocKeys.add(key);

    modifiedOperands[opIndex] = arg.type === 'address' ? zeroAddressOperand(opText) : '0';

    // For PCREL_LO12 relocations on generated-label pseudo-instructions, use
    // the generated label instead of the original symbol.
    let symbolName = result.innerSymbol;
    if (hasGeneratedLabel) {
      if (result.relocType === R_RISCV_PCREL_LO12_I || result.relocType === R_RISCV_PCREL_LO12_S) {
        symbolName = `.Lpcrel${locationCounter.toString(16)}`;
      }
    }

    relocations.push({
      offset: locationCounter + subOffset,
      section: '.text',
      type: result.relocType,
      symbolName,
      addend: 0,
    });
    subOffset += 4;
  }
  return { relocations, modifiedOperands };
};

/**
 * Resolve the size, relocations, and encoder operands of one instruction.
 *
 * @param mnemonic - Lowercased mnemonic.
 * @param operands - Classified operands.
 * @param address - Address of the instruction's first byte.
 * @param section - Section the instruction appears in.
 * @param line - Source line for error context.
 * @returns The instruction's size, relocations, and encoder operands.
 * @throws Error if a required extension is missing or an operand is invalid.
 */
export const placeInstruction = (
  mnemonic: string,
  operands: readonly Operand[],
  address: number,
  section: string,
  line: number
): InstructionPlacement => {
  // parseInstruction already rejected an unknown mnemonic.
  const entry = INSTRUCTION_MAP.get(mnemonic)!;

  const texts = operands.map((operand) => operand.text);
  const signature = selectSignature(entry.signatures, texts);
  if (signature === undefined) {
    throw new Error(`Wrong number of operands for "${mnemonic}" at line ${line}`);
  }
  const size = resolveInstructionSize(entry, mnemonic, mnemonic, texts, line);
  const { relocations, modifiedOperands } = collectRelocationsForLine(
    signature,
    texts,
    mnemonic,
    mnemonic,
    line,
    address
  );

  return {
    size,
    signature,
    operands: texts,
    modifiedOperands,
    references: collectReferences(operands),
    relocations: relocations.map((relocation) => ({ ...relocation, section })),
    compressed: size === 2,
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
