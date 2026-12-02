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
import { R_RISCV_32, R_RISCV_64 } from '#relocation';
import type { RelocationSpec } from '#relocation';
import { SYMBOL_OFFSET_PATTERN, SYMBOL_PATTERN } from '#assemble/parse/labels';
import type { SourceLocation } from '#assemble/source';
import { decodeString, unquote } from '#utils/string';
import type { DataOperand, DirectiveStatement, Statement } from '#assemble/parse/types';

/** Built-in section names that directives select without naming a new one. */
const BUILTIN_SECTIONS: ReadonlySet<string> = new Set(['.text', '.data', '.rodata', '.bss']);

/** Fixed-width data directive names mapped to their byte width. */

const ELEMENT_SIZES: ReadonlyMap<string, number> = new Map([
  ['.byte', 1],
  ['.half', 2],
  ['.short', 2],
  ['.2byte', 2],
  ['.word', 4],
  ['.long', 4],
  ['.4byte', 4],
  ['.dword', 8],
  ['.quad', 8],
  ['.8byte', 8],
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
  if (section === '.bss' && !BSS_DIRECTIVES_IN_BSS.has(name)) {
    throw new Error(`${source.name}:${source.line}: "${name}" is not allowed in .bss`);
  }
};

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
 * Extract the payload of `.section`.
 *
 * @param texts - Operand texts: name, optional flag letters, optional type.
 * @param source - Location used in error messages.
 * @returns The section name, flag letters, and type.
 */

const parseSectionFields = (
  texts: readonly string[],
  source: SourceLocation
): { section: string; flags: string | null; sectionType: string | null } => {
  if (texts.length === 0) {
    throw new Error(`${source.name}:${source.line}: .section requires a section name`);
  }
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

const parseAlignmentFields = (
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
 * Extract the payload of `.zero` or `.space`.
 *
 * @param name - Directive name, for error messages.
 * @param texts - Operand texts: size, optional fill byte.
 * @param source - Location used in error messages.
 * @returns The reserved size and fill byte.
 */

const parseSpaceFields = (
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

const parseSymbolFields = (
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
  const base = { name };

  // Section-switch directives take no operands.
  if (BUILTIN_SECTIONS.has(name)) {
    if (texts.length > 0) {
      throw new Error(`${source.name}:${source.line}: "${name}" takes no operands`);
    }
    return { ...base, name };
  }

  // Fixed-width data directives carry an element size from the lookup table.
  if (ELEMENT_SIZES.has(name)) {
    return {
      ...base,
      name,
      elementSize: ELEMENT_SIZES.get(name)!,
      operands: texts.map((text) => parseDataOperand(text, source)),
    };
  }

  switch (name) {
    case '.section':
      return { ...base, name, ...parseSectionFields(texts, source) };
    case '.globl':
    case '.global':
      return { ...base, name, ...parseSymbolFields(texts, source) };
    case '.align':
    case '.p2align': {
      const { request, fill, maxSkip } = parseAlignmentFields(texts, source);
      const alignment = 2 ** request;
      if (!Number.isSafeInteger(alignment)) {
        throw new Error(`${source.name}:${source.line}: alignment out of range: 2^${request}`);
      }
      return { ...base, name, exponent: request, alignment, fill, maxSkip };
    }
    case '.balign': {
      const { request, fill, maxSkip } = parseAlignmentFields(texts, source);
      return { ...base, name, alignment: request, fill, maxSkip };
    }
    case '.string':
    case '.asciz':
      return {
        ...base,
        name,
        strings: texts.map((text) => {
          const d = decodeString(text);
          if (d === null)
            throw new Error(
              `${source.name}:${source.line}: expected a quoted string, got "${text}"`
            );
          return d;
        }),
      };
    case '.zero':
    case '.space':
      return { ...base, name, ...parseSpaceFields(name, texts, source) };
    default:
      throw new Error(`${source.name}:${source.line}: unsupported directive "${token}"`);
  }
};

/** What one directive contributes to its section. */
// Directive-placement model used exclusively within this file.

/**
 * Combine a directive payload with the position it was assigned.
 *
 * @param directive - Directive payload.
 * @param labels - Labels attached to the statement.
 * @param source - Location of the statement.
 * @param section - Section the directive appears in.
 * @param address - Address of the directive's first byte.
 * @returns The placed directive statement.
 * @throws Error if a fixed-width data element is out of range.
 */

// ── Internal types ───────────────────────────────────────────────────────────

// Directives permitted in .bss — used only by assertDirectiveAllowed internally.
const BSS_DIRECTIVES_IN_BSS: ReadonlySet<string> = new Set([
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

export const placeDirective = (
  directive: DirectiveStatement,
  labels: readonly string[],
  source: SourceLocation,
  section: string,
  address: number
): Statement => {
  const alignment = 'alignment' in directive ? directive.alignment : 0;
  let size = 0;
  const relocations: RelocationSpec[] = [];

  // Order matters: `size` is a common field on all placed statements.
  // Check unique payloads first.
  if ('strings' in directive) {
    // String literals (.string or .asciz). Carries `strings`.
    const encoder = new TextEncoder();
    const strings = directive.strings;
    size = strings.reduce(
      (total: number, text: string) => total + encoder.encode(text).length + 1,
      0
    );
  } else if ('size' in directive && !('elementSize' in directive)) {
    // Reserved space (.zero or .space). Carries `size` but no `elementSize`.
    size = directive.size;
  } else if ('elementSize' in directive) {
    // Fixed-width data: each element is `elementSize` bytes, and a symbol element
    // needs an absolute relocation of matching width.
    const data = directive as Extract<
      DirectiveStatement,
      { elementSize: number; operands: readonly DataOperand[] }
    >;
    const elementSize = data.elementSize;
    const limit = 1n << BigInt(elementSize * 8);
    data.operands.forEach((operand, index) => {
      if (operand.kind === 'number') {
        // Accept the signed minimum through the unsigned maximum of the element.
        if (operand.value < -(limit >> 1n) || operand.value >= limit) {
          throw new Error(
            `value ${operand.value} does not fit in ${elementSize} byte(s) at line ${source.line}`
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
    size = data.operands.length * elementSize;
  }

  let padding = 0;
  if (alignment > 0) {
    padding = (alignment - (address % alignment)) % alignment;
    const maxSkip =
      'maxSkip' in directive && typeof directive.maxSkip === 'number' ? directive.maxSkip : null;
    if (maxSkip !== null && padding > maxSkip) padding = 0;
  }
  return {
    ...directive,
    labels,
    source,
    section,
    address,
    size: padding + size,
    alignment,
    relocations,
    compressed: section === '.text' && padding > 0 && padding % 4 !== 0,
  };
};
/**
 * Resolve the section a directive selects, if it selects one.
 *
 * @param directive - Directive statement.
 * @returns The selected section name, or null when the directive is not a switch.
 */
export const sectionDirectiveTarget = (directive: DirectiveStatement): string | null => {
  if ('section' in directive) return directive.section;
  // Section switches carry nothing beyond `name`; everything else has extra payload.
  const hasPayload =
    'alignment' in directive ||
    'symbols' in directive ||
    'exponent' in directive ||
    'elementSize' in directive ||
    'strings' in directive ||
    'size' in directive;
  if (!hasPayload) return directive.name;
  return null;
};
