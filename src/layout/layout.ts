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
/* oxlint-disable complexity -- layout tracks per-section state across directives and instructions */

// Streaming layout pass for RISC-V source.  `layout` owns all address and
// section state and emits one `Placed` record per observable event: label
// definitions, section switches, global declarations, and directives or
// instructions with their sizes, references, and relocations.  Consumers fold
// the records into whatever shape they need.
//
// Per-instruction analysis (lengths, references, relocations) lives in
// `instruction-analysis.ts`; this module only walks sections and cursors.

import { selectSignature } from '#instructions';
import { parseDataDirective } from '#directives';
import {
  collectReferences,
  collectRelocationsForLine,
  lookupInstruction,
  resolveInstructionLength,
} from '#layout/instruction-analysis';
import { missingExtension } from '#march';
import type { RelocationSpec } from '#relocations';
import { parseStatement } from '#layout/statements';

/**
 * Content sections in fixed output order, each with its default alignment in
 * bytes. Directives may raise a section's alignment, but never lower it below
 * its default. This is the single source of truth for the section list and for
 * the alignments an empty section falls back to.
 */
export const SECTION_DEFAULTS = [
  { name: '.text', alignment: 4 },
  { name: '.data', alignment: 8 },
  { name: '.rodata', alignment: 8 },
  { name: '.bss', alignment: 8 },
] as const;

/** Content section names in fixed output order. */
export const SECTION_NAMES = SECTION_DEFAULTS.map((section) => section.name);

/** A single layout event emitted while streaming the source. */
export type Placed =
  | {
      readonly kind: 'label';
      readonly name: string;
      readonly section: string;
      readonly address: number;
      readonly line: number;
    }
  | { readonly kind: 'section'; readonly name: string }
  | { readonly kind: 'global'; readonly name: string }
  | {
      readonly kind: 'directive';
      readonly name: string;
      /** Directive source text without labels or comments, for pass-2 byte emission. */
      readonly text: string;
      readonly section: string;
      readonly address: number;
      readonly size: number;
      readonly alignment: number | null;
      readonly relocations: readonly RelocationSpec[];
      readonly compressed: boolean;
      readonly line: number;
    }
  | {
      readonly kind: 'instruction';
      readonly written: string;
      readonly mnemonic: string;
      readonly section: string;
      readonly address: number;
      readonly size: number;
      readonly operands: readonly string[];
      readonly modifiedOperands: readonly string[];
      readonly references: readonly string[];
      readonly relocations: readonly RelocationSpec[];
      readonly compressed: boolean;
      readonly line: number;
    };

/**
 * Record defined labels, rejecting duplicates.
 *
 * @param labels - Labels defined on the current line.
 * @param defined - Set of already-defined label names, updated in place.
 * @param lineNumber - One-based source line used in error messages.
 * @throws Error if any label is already defined.
 */
const recordLabels = (
  labels: readonly string[],
  defined: Set<string>,
  lineNumber: number
): void => {
  for (const label of labels) {
    if (defined.has(label)) {
      throw new Error(`Duplicate label "${label}" at line ${lineNumber}`);
    }
    defined.add(label);
  }
};

/**
 * Check whether an instruction's required extensions are enabled by -march.
 * Throws a descriptive error naming the mnemonic, missing extension, and the
 * requested ISA string when a requirement is not met.
 *
 * @param requires - Extension atoms required by the instruction.
 * @param written - Source spelling of the mnemonic.
 * @param lineNumber - Source line for error context.
 * @param allowedExtensions - The -march restriction to enforce, or undefined
 * for unrestricted mode.
 * @throws Error if a required extension is missing.
 */
const enforceMarchRestrictions = (
  requires: readonly string[],
  written: string,
  lineNumber: number,
  allowedExtensions?: { readonly set: ReadonlySet<string>; readonly isa: string }
): void => {
  if (!allowedExtensions) return;
  const missing = missingExtension(requires, allowedExtensions.set);
  if (missing !== null) {
    throw new Error(
      `Instruction "${written}" at line ${lineNumber} requires extension "${missing}" ` +
        `which is not enabled by -march=${allowedExtensions.isa}`
    );
  }
};

/**
 * Stream source lines and emit one `Placed` record per observable event.
 *
 * Section cursors start at `startAddress` for `.text` and at zero for every
 * other section.  Records are emitted in source order: label records first,
 * then the section/global/directive/instruction record for the statement.
 *
 * @param lines - Source lines in assembly order.
 * @param startAddress - Address assigned to the first `.text` byte.
 * @param allowedExtensions - The -march restriction to enforce, or undefined
 * for unrestricted mode.
 * @yields Layout events in source order.
 * @throws Error on invalid input, unknown mnemonics or directives, duplicate
 * labels, or address overflow.
 */
const layout = async function* (
  lines: AsyncIterable<string>,
  startAddress = 0,
  allowedExtensions?: { readonly set: ReadonlySet<string>; readonly isa: string }
): AsyncGenerator<Placed> {
  let currentSection: string = '.text';
  const sectionCounters = new Map<string, number>(
    SECTION_DEFAULTS.map(({ name }) => [name, name === '.text' ? startAddress : 0])
  );
  const definedLabels = new Set<string>();
  let lineNumber = 0;

  for await (const rawLine of lines) {
    lineNumber += 1;
    const { labels, statement } = parseStatement(rawLine, lineNumber);
    const locationCounter = sectionCounters.get(currentSection)!;

    recordLabels(labels, definedLabels, lineNumber);
    for (const label of labels) {
      yield {
        kind: 'label',
        name: label,
        section: currentSection,
        address: locationCounter,
        line: lineNumber,
      };
    }
    if (statement === null) continue;

    if (statement.kind === 'directive') {
      const { name, rest } = statement;
      const parts = rest.split(/\s+/);

      // Section switching directives
      if ((SECTION_NAMES as readonly string[]).includes(name)) {
        currentSection = name;
        yield { kind: 'section', name };
        continue;
      }
      if (name === '.section') {
        const sectionName = parts[1];
        if (sectionName === undefined) {
          throw new Error(`'.section' requires a section name at line ${lineNumber}`);
        }
        if (!(SECTION_NAMES as readonly string[]).includes(sectionName)) {
          throw new Error(`Unsupported section "${sectionName}" at line ${lineNumber}`);
        }
        currentSection = sectionName;
        yield { kind: 'section', name: sectionName };
        continue;
      }

      // Global symbol directives
      if (name === '.globl' || name === '.global') {
        const globalName = parts[1];
        if (globalName === undefined) {
          throw new Error(`"${name}" at line ${lineNumber} requires a label name`);
        }
        yield { kind: 'global', name: globalName };
        continue;
      }

      // Data directives
      let dirResult: ReturnType<typeof parseDataDirective>;
      try {
        dirResult = parseDataDirective(rest, currentSection, locationCounter);
      } catch (e) {
        throw new Error(`${(e as Error).message} at line ${lineNumber}`);
      }
      if (dirResult !== null) {
        // In .bss, only zero/space (reservations) and alignment directives are allowed.
        if (currentSection === '.bss') {
          if (
            name !== '.zero' &&
            name !== '.space' &&
            name !== '.align' &&
            name !== '.p2align' &&
            name !== '.balign'
          ) {
            throw new Error(
              `"${name}" at line ${lineNumber} in .bss section is not allowed; use .data or .rodata for initialized data`
            );
          }
        }
        // Detect when text alignment padding will use c.nop in pass 2
        // (padding >= 2 bytes and not a multiple of 4).
        const compressed =
          currentSection === '.text' &&
          (name === '.align' || name === '.p2align' || name === '.balign') &&
          dirResult.size >= 2 &&
          dirResult.size % 4 !== 0;
        sectionCounters.set(currentSection, locationCounter + dirResult.size);
        yield {
          kind: 'directive',
          name,
          text: rest,
          section: currentSection,
          address: locationCounter,
          size: dirResult.size,
          alignment: dirResult.alignment ?? null,
          relocations: dirResult.relocations,
          compressed,
          line: lineNumber,
        };
        continue;
      }

      // Unknown directive
      throw new Error(`Unknown directive "${name}" at line ${lineNumber}`);
    }

    // Instruction (only in .text section)
    if (currentSection !== '.text') {
      throw new Error(`Instruction not allowed in ${currentSection} section at line ${lineNumber}`);
    }

    const instruction = lookupInstruction(statement.written, statement.mnemonic, lineNumber);

    // Enforce -march restrictions during pass 1 (before any output).
    enforceMarchRestrictions(
      instruction.requires,
      statement.written,
      lineNumber,
      allowedExtensions
    );

    const operandList = statement.operands;
    const references = collectReferences(operandList);
    const compressed = statement.mnemonic.startsWith('c.');

    const signature = selectSignature(instruction.signatures, operandList);
    if (!signature) {
      throw new Error(
        `Wrong number of operands for "${statement.written}" at line ${lineNumber}: ` +
          `expected ${instruction.signatures.map((s) => s.sourceSignature.length).join(' or ')} operand(s), got ${operandList.length}`
      );
    }
    // If the signature uses a generatedLabel, define the label at this
    // instruction's offset *after* recording user labels on the same line.
    const hasGeneratedLabel = signature.encoderSignature.some((e) => e.type === 'generatedLabel');
    if (hasGeneratedLabel) {
      const genLabel = `.Lpcrel${locationCounter.toString(16)}`;
      if (definedLabels.has(genLabel)) {
        throw new Error(
          `Generated label "${genLabel}" at line ${lineNumber} conflicts with existing definition`
        );
      }
      definedLabels.add(genLabel);
      yield {
        kind: 'label',
        name: genLabel,
        section: '.text',
        address: locationCounter,
        line: lineNumber,
      };
    }

    const { relocations, modifiedOperands } = collectRelocationsForLine(
      instruction,
      signature,
      operandList,
      statement.written,
      statement.mnemonic,
      lineNumber,
      locationCounter
    );
    const instructionLength = resolveInstructionLength(
      instruction,
      statement.mnemonic,
      statement.written,
      operandList,
      lineNumber
    );
    const nextLocation = locationCounter + instructionLength;
    if (!Number.isSafeInteger(nextLocation)) {
      throw new Error(`Address overflow at line ${lineNumber}`);
    }
    sectionCounters.set('.text', nextLocation);
    yield {
      kind: 'instruction',
      written: statement.written,
      mnemonic: statement.mnemonic,
      section: '.text',
      address: locationCounter,
      size: instructionLength,
      operands: operandList,
      modifiedOperands,
      references,
      relocations,
      compressed,
      line: lineNumber,
    };
  }
};

export default layout;
