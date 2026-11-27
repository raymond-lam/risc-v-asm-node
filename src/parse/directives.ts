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

// Directive statements.  Each directive carries the semantics its operands imply:
// the section to switch to, exported symbol names, an alignment in bytes, data
// elements with their size and operands, or decoded string contents.

import { parseIntegerLiteral } from '#utils/integer';
import type { RelocationSpec } from '#parse/relocation';
import { SYMBOL_OFFSET_PATTERN, SYMBOL_PATTERN } from '#parse/labels';
import type { SourceLocation } from '#utils/sourceLine';
import { decodeString } from '#utils/string';

/** Absolute relocation emitted for a four-byte data element. */
const R_RISCV_32 = 1;

/** Absolute relocation emitted for an eight-byte data element. */
const R_RISCV_64 = 2;

/** One element of a data directive: a literal, or a symbol plus a constant offset. */

export type DataOperand =
  | Readonly<{ kind: 'number'; value: bigint }>
  | Readonly<{ kind: 'symbol'; name: string; offset: bigint }>;

/** Directives that select a section without naming it. */

type SectionSwitchName = '.text' | '.data' | '.rodata' | '.bss';

/** Directives that emit fixed-width data elements. */

type DataDirectiveName =
  | '.byte'
  | '.half'
  | '.short'
  | '.2byte'
  | '.word'
  | '.long'
  | '.4byte'
  | '.dword'
  | '.quad'
  | '.8byte';

/**
 * One assembly directive, with the semantics its operands imply extracted.
 *
 * Discriminate on `name`, except for the section-switch group, whose members
 * carry no payload beyond the name itself.
 */

export type DirectiveStatement =
  // Section selection: `.text`, `.data`, `.rodata`, `.bss`.
  | Readonly<{
      kind: 'directive';
      name: SectionSwitchName;
    }>
  // `.section NAME[, "FLAGS"[, @TYPE]]`.
  | Readonly<{
      kind: 'directive';
      name: '.section';
      section: string;
      /** Raw flag letters such as `ax`, or null when none were given. */
      flags: string | null;
      /** Section type without its `@` or `%` prefix, or null when none was given. */
      sectionType: string | null;
    }>
  // `.globl` and `.global`: symbols to export with default visibility.
  | Readonly<{
      kind: 'directive';
      name: '.globl' | '.global';
      symbols: readonly string[];
    }>
  // `.align` and `.p2align`: alignment expressed as a power-of-two exponent.
  | Readonly<{
      kind: 'directive';
      name: '.align' | '.p2align';
      /** Exponent as written. */
      exponent: number;
      /** Byte boundary the exponent expands to. */
      alignment: number;
      /** Fill byte, or null to let the section choose. */
      fill: number | null;
      /** Largest padding tolerated before alignment is skipped, or null. */
      maxSkip: number | null;
    }>
  // `.balign`: alignment expressed directly in bytes.
  | Readonly<{
      kind: 'directive';
      name: '.balign';
      alignment: number;
      fill: number | null;
      maxSkip: number | null;
    }>
  // Fixed-width data: `.byte`, `.half`, `.word`, `.dword`, and their aliases.
  | Readonly<{
      kind: 'directive';
      name: DataDirectiveName;
      /** Bytes per element. */
      elementSize: number;
      operands: readonly DataOperand[];
    }>
  // NUL-terminated strings, already decoded from their source escapes.
  | Readonly<{
      kind: 'directive';
      name: '.string' | '.asciz';
      /** Decoded contents; a terminating NUL is implied, not included. */
      strings: readonly string[];
    }>
  // Reserved space.
  | Readonly<{
      kind: 'directive';
      name: '.zero' | '.space';
      size: number;
      fill: number | null;
    }>;

/** Bytes per element for each fixed-width data directive. */

const ELEMENT_SIZES: Readonly<Record<DataDirectiveName, number>> = {
  '.byte': 1,
  '.half': 2,
  '.short': 2,
  '.2byte': 2,
  '.word': 4,
  '.long': 4,
  '.4byte': 4,
  '.dword': 8,
  '.quad': 8,
  '.8byte': 8,
};

// Directives that may appear in .bss, which holds no bytes in the file.

export const BSS_DIRECTIVES: ReadonlySet<string> = new Set([
  '.zero',
  '.space',
  '.align',
  '.p2align',
  '.balign',
  '.globl',
  '.global',
  '.section',
  '.text',
  '.data',
  '.rodata',
  '.bss',
]);

/**
 * Reject a start address that is not a nonnegative safe integer.
 *
 * @param startAddress - Address assigned to the first `.text` byte.
 * @throws Error if the address is negative, fractional, or out of range.
 */
export const assertStartAddress = (startAddress: number): void => {
  if (!Number.isSafeInteger(startAddress) || startAddress < 0) {
    throw new Error(`startAddress must be a nonnegative safe integer, got ${startAddress}`);
  }
};

/**
 * Reject a directive that cannot appear in the current section.
 *
 * @param name - Lowercased directive name.
 * @param section - Section the directive appears in.
 * @param source - Location of the statement, for error messages.
 * @throws Error if the directive is not allowed in that section.
 */
export const assertDirectiveAllowed = (
  name: string,
  section: string,
  source: SourceLocation
): void => {
  if (section === '.bss' && !BSS_DIRECTIVES.has(name)) {
    throw new Error(`${source.name}:${source.line}: "${name}" is not allowed in .bss`);
  }
};

/**
 * Whether a directive name selects a section without naming it.
 *
 * @param name - Lowercased directive name.
 * @returns True for `.text`, `.data`, `.rodata`, and `.bss`.
 */

const isSectionSwitch = (name: string): name is SectionSwitchName =>
  name === '.text' || name === '.data' || name === '.rodata' || name === '.bss';

/**
 * Whether a directive name emits fixed-width data elements.
 *
 * @param name - Lowercased directive name.
 * @returns True for `.byte`, `.half`, `.word`, `.dword`, and their aliases.
 */

const isDataDirective = (name: string): name is DataDirectiveName => name in ELEMENT_SIZES;

/**
 * Parse one element of a data directive.
 *
 * @param text - Element text: a literal, a symbol, or `symbol±constant`.
 * @param source - Location used in error messages.
 * @returns The classified element.
 * @throws Error if the element is not a literal or a supported symbol expression.
 */

const parseDataOperand = (text: string, source: SourceLocation): DataOperand => {
  const value = parseIntegerLiteral(text);
  if (value !== null) return { kind: 'number', value };

  const symbolOffset = SYMBOL_OFFSET_PATTERN.exec(text);
  if (symbolOffset) {
    const magnitude = parseIntegerLiteral(symbolOffset[3]!);
    if (magnitude === null) {
      throw new Error(`${source.name}:${source.line}: unsupported data operand "${text}"`);
    }
    const negative = symbolOffset[2] === '-';
    return { kind: 'symbol', name: symbolOffset[1]!, offset: negative ? -magnitude : magnitude };
  }

  if (SYMBOL_PATTERN.test(text)) return { kind: 'symbol', name: text, offset: 0n };

  throw new Error(`${source.name}:${source.line}: unsupported data operand "${text}"`);
};

/**
 * Decode a string operand, rejecting anything that is not a quoted literal.
 *
 * @param text - Operand text.
 * @param source - Location used in error messages.
 * @returns The decoded contents, without a terminating NUL.
 * @throws Error if the operand is not a double-quoted string.
 */

const decodeOperand = (text: string, source: SourceLocation): string => {
  const decoded = decodeString(text);
  if (decoded === null) {
    throw new Error(`${source.name}:${source.line}: expected a quoted string, got "${text}"`);
  }
  return decoded;
};

/**
 * Extract the payload of `.section`.
 *
 * @param texts - Operand texts: name, optional flag letters, optional type.
 * @param source - Location used in error messages.
 * @returns The section name, flag letters, and type.
 */

const sectionFields = (
  texts: readonly string[],
  source: SourceLocation
): { section: string; flags: string | null; sectionType: string | null } => {
  if (texts.length === 0) {
    throw new Error(`${source.name}:${source.line}: .section requires a section name`);
  }
  const unquote = (text: string): string =>
    text.length >= 2 && text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1) : text;
  const flags = texts[1] === undefined ? null : unquote(texts[1]);
  const rawType = texts[2];
  const sectionType = rawType === undefined ? null : rawType.replace(/^[@%]/, '').toLowerCase();
  return { section: unquote(texts[0]!), flags, sectionType };
};

/**
 * Extract the operand payload shared by `.align`, `.p2align`, and `.balign`.
 *
 * @param texts - Operand texts: alignment request, optional fill, optional max skip.
 * @param source - Location used in error messages.
 * @returns The alignment request as written, fill byte, and max skip.
 */

const alignmentFields = (
  texts: readonly string[],
  source: SourceLocation
): { request: number; fill: number | null; maxSkip: number | null } => {
  if (texts.length === 0) {
    throw new Error(`${source.name}:${source.line}: alignment directive requires an operand`);
  }
  // TODO: validate that these operands are integer literals within range.
  // For now an unparsable value quietly becomes zero.
  return {
    request: Number(parseIntegerLiteral(texts[0]!) ?? 0n),
    fill: texts[1] === undefined ? null : Number(parseIntegerLiteral(texts[1]) ?? 0n),
    maxSkip: texts[2] === undefined ? null : Number(parseIntegerLiteral(texts[2]) ?? 0n),
  };
};

/**
 * Expand a power-of-two alignment exponent into a byte boundary.
 *
 * @param exponent - Alignment exponent.
 * @param source - Location used in error messages.
 * @returns The byte boundary.
 * @throws Error if the boundary is too large to represent exactly.
 */

const powerOfTwoAlignment = (exponent: number, source: SourceLocation): number => {
  const alignment = 2 ** exponent;
  if (!Number.isSafeInteger(alignment)) {
    throw new Error(`${source.name}:${source.line}: alignment out of range: 2^${exponent}`);
  }
  return alignment;
};

/**
 * Extract the payload of `.zero` or `.space`.
 *
 * @param name - Directive name, for error messages.
 * @param texts - Operand texts: size, optional fill byte.
 * @param source - Location used in error messages.
 * @returns The reserved size and fill byte.
 */

const spaceFields = (
  name: string,
  texts: readonly string[],
  source: SourceLocation
): { size: number; fill: number | null } => {
  if (texts.length === 0) {
    throw new Error(`${source.name}:${source.line}: ${name} requires a size`);
  }
  // TODO: validate that the size and fill operands are integer literals within range.
  // For now an unparsable value quietly becomes zero.
  return {
    size: Number(parseIntegerLiteral(texts[0]!) ?? 0n),
    fill: texts[1] === undefined ? null : Number(parseIntegerLiteral(texts[1]) ?? 0n),
  };
};

/**
 * Extract the symbol list of `.globl` or `.global`.
 *
 * @param texts - Operand texts, one symbol name each.
 * @param source - Location used in error messages.
 * @returns The symbol names.
 * @throws Error if an operand is not a symbol name.
 */

const symbolFields = (
  texts: readonly string[],
  source: SourceLocation
): { symbols: readonly string[] } => {
  if (texts.length === 0) {
    throw new Error(`${source.name}:${source.line}: .globl requires at least one symbol`);
  }
  for (const text of texts) {
    if (!SYMBOL_PATTERN.test(text)) {
      throw new Error(`${source.name}:${source.line}: "${text}" is not a symbol name`);
    }
  }
  return { symbols: texts };
};

/**
 * Parse one directive statement, extracting the semantics its operands imply.
 *
 * @param token - Directive as written, including its leading dot.
 * @param texts - Operand texts.
 * @param source - Location of the line the statement starts on.
 * @returns The parsed directive statement.
 * @throws Error if the directive is not implemented or an operand is invalid.
 */

// A symbol assignment statement: an identifier, a single `=`, then an expression.
// The lookahead rejects `==`, which belongs to an expression rather than a
// statement.  Matched only so it can be reported, never emitted.
export const ASSIGNMENT_PATTERN = /^([A-Za-z_.$][A-Za-z0-9_.$]*)\s*=(?!=)\s*(\S.*)$/;
export const parseDirective = (
  token: string,
  texts: readonly string[],
  source: SourceLocation
): DirectiveStatement => {
  const name = token.toLowerCase();
  const base = { kind: 'directive' } as const;

  if (isSectionSwitch(name)) {
    if (texts.length > 0) {
      throw new Error(`${source.name}:${source.line}: "${name}" takes no operands`);
    }
    return { ...base, name };
  }

  if (isDataDirective(name)) {
    return {
      ...base,
      name,
      elementSize: ELEMENT_SIZES[name],
      operands: texts.map((text) => parseDataOperand(text, source)),
    };
  }

  switch (name) {
    case '.section':
      return { ...base, name, ...sectionFields(texts, source) };
    case '.globl':
    case '.global':
      return { ...base, name, ...symbolFields(texts, source) };
    case '.align':
    case '.p2align': {
      const { request, fill, maxSkip } = alignmentFields(texts, source);
      return {
        ...base,
        name,
        exponent: request,
        alignment: powerOfTwoAlignment(request, source),
        fill,
        maxSkip,
      };
    }
    case '.balign': {
      const { request, fill, maxSkip } = alignmentFields(texts, source);
      return { ...base, name, alignment: request, fill, maxSkip };
    }
    case '.string':
    case '.asciz':
      return { ...base, name, strings: texts.map((text) => decodeOperand(text, source)) };
    case '.zero':
    case '.space':
      return { ...base, name, ...spaceFields(name, texts, source) };
    default:
      throw new Error(`${source.name}:${source.line}: unsupported directive "${token}"`);
  }
};

/** What one directive contributes to its section. */
export type DirectivePlacement = Readonly<{
  /** Bytes the directive itself occupies, excluding alignment padding. */
  size: number;
  relocations: readonly RelocationSpec[];
  /** Byte boundary an alignment directive requests, or 0 when none. */
  alignment: number;
}>;

/**
 * Bytes an alignment directive requests, or 0 for anything else.
 *
 * @param directive - Directive statement.
 * @returns The requested byte boundary, or 0.
 */
const requestedAlignment = (directive: DirectiveStatement): number =>
  directive.name === '.align' || directive.name === '.p2align' || directive.name === '.balign'
    ? directive.alignment
    : 0;

/**
 * Resolve the size, relocations, and requested alignment of one directive.
 *
 * @param directive - Directive statement.
 * @param section - Section the directive appears in.
 * @param address - Address of the directive's first byte.
 * @param line - Source line for error context.
 * @returns The directive's size, relocations, and requested alignment.
 * @throws Error if the directive names a section this assembler does not emit.
 */
export const placeDirective = (
  directive: DirectiveStatement,
  section: string,
  address: number,
  line: number
): DirectivePlacement => {
  const alignment = requestedAlignment(directive);

  if (directive.name === '.section') {
    // Any section name is accepted; only the walk decides what gets emitted.
    return { size: 0, relocations: [], alignment };
  }
  if (directive.name === '.zero' || directive.name === '.space') {
    return { size: directive.size, relocations: [], alignment };
  }
  if (directive.name === '.string' || directive.name === '.asciz') {
    const encoder = new TextEncoder();
    const size = directive.strings.reduce(
      (total, text) => total + encoder.encode(text).length + 1,
      0
    );
    return { size, relocations: [], alignment };
  }
  if (!('elementSize' in directive)) {
    // Section switches, visibility declarations, and alignment take no bytes here.
    return { size: 0, relocations: [], alignment };
  }

  // Fixed-width data: each element is `elementSize` bytes, and a symbol element
  // needs an absolute relocation of matching width.
  const elementSize = directive.elementSize;
  const limit = 1n << BigInt(elementSize * 8);
  const relocations: RelocationSpec[] = [];
  directive.operands.forEach((operand, index) => {
    if (operand.kind === 'number') {
      // Accept the signed minimum through the unsigned maximum of the element.
      if (operand.value < -(limit >> 1n) || operand.value >= limit) {
        throw new Error(
          `value ${operand.value} does not fit in ${elementSize} byte(s) at line ${line}`
        );
      }
      return;
    }
    relocations.push({
      offset: address + index * elementSize,
      section,
      type: elementSize === 8 ? R_RISCV_64 : R_RISCV_32,
      symbolName: operand.name,
      addend: Number(operand.offset),
    });
  });
  return { size: directive.operands.length * elementSize, relocations, alignment };
};
/**
 * Resolve the section a directive selects, if it selects one.
 *
 * @param directive - Directive statement.
 * @returns The selected section name, or null when the directive is not a switch.
 */
export const switchedSection = (directive: DirectiveStatement): string | null => {
  if (directive.name === '.section') return directive.section;
  if (
    directive.name === '.text' ||
    directive.name === '.data' ||
    directive.name === '.rodata' ||
    directive.name === '.bss'
  ) {
    return directive.name;
  }
  return null;
};
