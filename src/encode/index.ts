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

// Pass 2: turn placed statements into bytes.  Every address, size, and
// relocation was decided by the statements pass, so this module only converts
// instructions and directive payloads into bytes.  `.text` chunks stream out one
// statement at a time; `.data` and `.rodata` are buffered until the end.

import { INSTRUCTION_MAP } from '#instructions';
import { resolveOperands } from '#encode/operands';
import { writeInteger } from '#utils/bytes';
import type { DirectiveStatement, Statement } from '#parse';
import type { SourceLocation } from '#utils/sourceLine';

// Local type matching DataOperand to avoid importing from sibling package.
type DataOperand =
  | Readonly<{ kind: 'number'; value: bigint }>
  | Readonly<{ kind: 'symbol'; name: string; offset: bigint }>;

const EMPTY_BYTES = new Uint8Array(0);
/** 4-byte `nop` and 2-byte `c.nop`, used to pad `.text`. */
const NOP4 = Uint8Array.from([0x13, 0x00, 0x00, 0x00]);
const CNOP2 = Uint8Array.from([0x01, 0x00]);

/**
 * Materialize the bytes of a data or string directive.
 *
 * Symbol operands contribute zero bytes here; the relocation recorded by the
 * statements pass supplies the value when the object is linked.
 *
 * @param directive - Directive payload.
 * @returns The bytes this directive contributes to its section.
 */
const contentBytes = (directive: DirectiveStatement): Uint8Array => {
  // Order matters: `size` is a common field on all placed statements.
  if ('strings' in directive) {
    const encoder = new TextEncoder();
    const bytes: number[] = [];
    for (const text of directive.strings) bytes.push(...encoder.encode(text), 0);
    return Uint8Array.from(bytes);
  }
  if ('size' in directive && !('elementSize' in directive)) {
    return new Uint8Array(directive.size);
  }
  if (!('elementSize' in directive)) return EMPTY_BYTES;

  const data = directive as DirectiveStatement & {
    elementSize: number;
    operands: readonly unknown[];
  };
  const bytes = new Uint8Array(data.operands.length * data.elementSize);
  let offset = 0;
  for (const raw of data.operands) {
    const operand = raw as DataOperand;
    if (operand.kind === 'number') {
      writeInteger(bytes, offset, operand.value, data.elementSize);
    }
    offset += data.elementSize;
  }
  return bytes;
};

/**
 * Encode a stream of placed statements into section bytes.
 *
 * @param statements - Placed statements in source order.
 * @param symbols - Symbol-table mapping label names to byte addresses.
 * @yields `.text` bytes in source order, then buffered `.data` bytes, then
 * buffered `.rodata` bytes.  `.bss` occupies no file space.
 * @throws Error if an encoder's byte length disagrees with the placed size.
 */
/**
 * Materialize one placed directive: padding bytes for an alignment request,
 * otherwise the directive's own content.
 *
 * @param statement - Placed directive statement.
 * @returns The bytes this directive contributes to its section.
 */
const directiveBytes = (
  statement: DirectiveStatement &
    Readonly<{ section: string; size: number; alignment: number; source: SourceLocation }>
): Uint8Array => {
  if (statement.alignment === 0) return contentBytes(statement);
  if (statement.section !== '.text') return new Uint8Array(statement.size);
  if (statement.size % 2 !== 0) {
    throw new Error(
      `${statement.source.name}:${statement.source.line}: padding ${statement.size} byte(s) ` +
        'cannot be represented with valid instructions'
    );
  }
  // Pad with whole instructions: `nop` where possible, then one `c.nop`.
  const fill = new Uint8Array(statement.size);
  let pos = 0;
  while (pos + 4 <= statement.size) {
    fill.set(NOP4, pos);
    pos += 4;
  }
  if (pos + 2 <= statement.size) fill.set(CNOP2, pos);
  return fill;
};

export async function* encode(
  statements: AsyncIterable<Statement>,
  symbols: ReadonlyMap<string, number>
): AsyncGenerator<Uint8Array, void> {
  const dataChunks: Uint8Array[] = [];
  const rodataChunks: Uint8Array[] = [];
  const bufferedSections = new Map<string, Uint8Array[]>([
    ['.data', dataChunks],
    ['.rodata', rodataChunks],
  ]);

  for await (const statement of statements) {
    if ('mnemonic' in statement) {
      const entry = INSTRUCTION_MAP.get(statement.mnemonic)!;
      const args = resolveOperands(statement.modifiedOperands, statement.signature, {
        address: statement.address,
        symbols,
        mnemonic: statement.mnemonic,
      });
      const bytes = entry.encode(...args);
      if (bytes.length !== statement.size) {
        throw new Error(
          `${statement.source.name}:${statement.source.line}: encoder produced ` +
            `${bytes.length} byte(s) but the statements pass sized it as ${statement.size}`
        );
      }
      yield bytes;
      continue;
    }

    if (!('name' in statement)) continue;

    const bytes = directiveBytes(statement);
    if (statement.section === '.text') {
      if (bytes.length > 0) yield bytes;
      continue;
    }
    const buffer = bufferedSections.get(statement.section);
    if (buffer !== undefined && bytes.length > 0) buffer.push(bytes);
  }

  // Yield buffered data, then rodata bytes after all text instruction chunks.
  for (const chunk of dataChunks) yield chunk;
  for (const chunk of rodataChunks) yield chunk;
}
