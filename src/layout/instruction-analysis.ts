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

// Per-instruction-line analysis, independent of any section or address state.
// Given a mnemonic, its registry entry, and its operand texts, these helpers
// derive the encoded length, the symbol references, and the relocation
// specifications together with zero-substituted operands.  The layout pass
// supplies the location counter; nothing here reads or writes section state.

import { INSTRUCTION_MAP, isRegisterText } from '#instructions';
import type { InstructionSignature } from '#instructions';
import { parseIntegerLiteral, parseOperator } from '#parse';
import {
  R_RISCV_LO12_I,
  R_RISCV_LO12_S,
  R_RISCV_HI20,
  R_RISCV_PCREL_HI20,
  R_RISCV_PCREL_LO12_I,
  R_RISCV_PCREL_LO12_S,
  relocationTypeForArg,
} from '#relocations';
import type { RelocationSpec } from '#relocations';

type InstructionEntry = NonNullable<ReturnType<typeof INSTRUCTION_MAP.get>>;

// Match offset(base) where offset may contain parentheses (e.g., %hi(sym)).
const OFFSET_BASE_OPERAND = /^(.*)\(([^()]+)\)$/;

/**
 * Look up a mnemonic in the authoritative instruction registry.
 *
 * @param written - Source spelling of the mnemonic, used in error messages.
 * @param mnemonic - Normalized (lowercase) mnemonic.
 * @param lineNumber - One-based source line used in error messages.
 * @returns The instruction map entry.
 * @throws Error if the mnemonic is unknown.
 */
export const lookupInstruction = (
  written: string,
  mnemonic: string,
  lineNumber: number
): InstructionEntry => {
  const instruction = INSTRUCTION_MAP.get(mnemonic);
  if (!instruction) {
    throw new Error(`Unknown mnemonic "${written}" at line ${lineNumber}`);
  }
  return instruction;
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
export const resolveInstructionLength = (
  instruction: InstructionEntry,
  mnemonic: string,
  written: string,
  operands: readonly string[],
  lineNumber: number
): number => {
  if (typeof instruction.instructionLength !== 'function') {
    return instruction.instructionLength;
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
  return instruction.instructionLength(0, value);
};

/**
 * Determine whether an operand text is a symbol reference (not a register or
 * numeric literal).
 *
 * @param text - Trimmed operand text.
 * @returns True if the operand names a symbol that must be relocated.
 */
const isSymbolRef = (text: string): boolean => {
  if (text.length === 0) return false;
  if (isRegisterText(text)) return false;
  const op = parseOperator(text);
  if (op) {
    // If inner is numeric literal, treat as constant, not a symbol reference.
    return parseIntegerLiteral(op.inner) === null;
  }
  return parseIntegerLiteral(text) === null;
};

/**
 * Collect symbol reference texts from an instruction's operand list.
 *
 * @param operands - Individual operand texts.
 * @returns Every operand text that is a symbol reference.
 */
export const collectReferences = (operands: readonly string[]): string[] => {
  const refs: string[] = [];
  for (const op of operands) {
    // For address operands like `offset(base)`, check both parts.
    // The base is always a register. The offset may be a symbol.
    if (isSymbolRef(op)) {
      refs.push(op);
    }
  }
  return refs;
};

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
const processEncoderArgForRelocation = (
  encArg: Extract<
    InstructionSignature['encoderSignature'][number],
    { readonly type: 'address' | 'number' }
  >,
  opText: string,
  written: string,
  mnemonic: string,
  lineNumber: number,
  instruction: InstructionEntry
): { readonly relocType: number; readonly innerSymbol: string } | null => {
  const candidateText = extractCandidateText(opText, encArg);
  if (candidateText === null) return null;
  const op = parseOperator(candidateText);
  const innerSymbol = op ? op.inner : candidateText;
  const relocType = relocationTypeForArg(encArg, candidateText, instruction, mnemonic);
  validateOperator(op, relocType, mnemonic, written, lineNumber);
  return { relocType, innerSymbol };
};

/**
 * Collect relocation specifications for a single instruction line, along with
 * the operand list with symbol operands replaced by zero placeholders.
 *
 * @param instruction - Instruction entry from INSTRUCTION_MAP.
 * @param signature - Matching instruction signature.
 * @param operandList - Trimmed operand strings.
 * @param written - Source spelling of the mnemonic.
 * @param mnemonic - Normalized mnemonic.
 * @param lineNumber - Source line for error context.
 * @param locationCounter - Current byte address.
 * @returns The relocation specifications and zero-substituted operands.
 */
export const collectRelocationsForLine = (
  instruction: InstructionEntry,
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
    const result = processEncoderArgForRelocation(
      arg,
      opText,
      written,
      mnemonic,
      lineNumber,
      instruction
    );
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
