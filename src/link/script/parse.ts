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

import type { SyntaxNode } from '@lezer/common';
import { buildParser } from '@lezer/generator';
import { ExternalTokenizer } from '@lezer/lr';

type SectionPattern = string;

/** A parsed linker script. */
export type LinkerScript = Readonly<{
  /** Entry point symbol name. */
  entry: string;
  /** Memory region definitions. */
  regions: readonly MemoryRegion[];
  /** Output section definitions. */
  sections: readonly OutputSectionDef[];
}>;

/** A memory region from the MEMORY block. */
export type MemoryRegion = Readonly<{
  name: string;
  /** Permission flags: 'r', 'w', 'x', or a combination. */
  flags: string;
  /** Origin address. */
  origin: bigint;
  /** Length in bytes. */
  length: bigint;
}>;

/** An output section definition from SECTIONS. */
export type OutputSectionDef = Readonly<{
  /** Output section name. */
  name: string;
  /** Whether this is NOLOAD (NOBITS). */
  noLoad: boolean;
  /** Memory region to place this in, or null for sequential. */
  region: string | null;
  /** Input section patterns to match. */
  patterns: readonly SectionPattern[];
  /** Explicit address override, or null. */
  address: bigint | null;
}>;

const LINKER_SCRIPT_GRAMMAR = String.raw`
@top Script { (Entry | Memory | Sections)* }

Entry { "ENTRY" "(" Symbol ")" }
Memory { "MEMORY" "{" MemoryRegion* "}" }
MemoryRegion { Symbol "(" Flags? ")" ":" "ORIGIN" "=" Number "," "LENGTH" "=" Number ";"? }
Sections { "SECTIONS" "{" OutputSection* "}" }
OutputSection { Symbol NoLoad? Address? ":" "{" InputSection* "}" Region? ";"? }
NoLoad { "(" "NOLOAD" ")" }
Address { Number }
InputSection { "*" "(" Pattern ")" ";"? }
Region { ">" Symbol }

@skip { whitespace | LineComment | BlockComment }
@external tokens comments from "./comments" { LineComment, BlockComment }

@tokens {
  Symbol { $[A-Za-z_.] $[A-Za-z0-9_.$]* }
  Flags { $[rwx]+ }
  Number { ("0x" hexDigit+ | "0X" hexDigit+ | digit+) ("K" | "M" | "G")? }
  Pattern { $[A-Za-z0-9_.$*?/\-]+ }
  digit { $[0-9] }
  hexDigit { $[0-9A-Fa-f] }
  whitespace { $[ \t\r\n]+ }
}
`;

const SLASH = 47;
const ASTERISK = 42;
const LINE_FEED = 10;
const CARRIAGE_RETURN = 13;

const linkerScriptParser = buildParser(LINKER_SCRIPT_GRAMMAR, {
  externalTokenizer: (_name, terms) =>
    new ExternalTokenizer((input) => {
      const initial = input.next;
      const marker = input.peek(1);
      if (initial !== SLASH || (marker !== SLASH && marker !== ASTERISK)) return;
      input.advance(2);
      if (marker === SLASH) {
        let ch: number = input.next;
        while (ch >= 0 && ch !== LINE_FEED && ch !== CARRIAGE_RETURN) {
          input.advance();
          ch = input.next;
        }
        input.acceptToken(terms.LineComment!);
        return;
      }
      let ch: number = input.next;
      while (ch >= 0) {
        if (ch === ASTERISK && input.peek(1) === SLASH) {
          input.advance(2);
          input.acceptToken(terms.BlockComment!);
          return;
        }
        input.advance();
        ch = input.next;
      }
    }),
});

const NUMBER_SCALES: ReadonlyMap<string, bigint> = new Map([
  ['K', 1024n],
  ['M', 1024n ** 2n],
  ['G', 1024n ** 3n],
]);

/** Create an error with the one-based source position of a syntax node. */
const scriptError = (text: string, node: SyntaxNode, message: string): Error => {
  const precedingText = text.slice(0, node.from);
  const line = precedingText.split('\n').length;
  const column = node.from - precedingText.lastIndexOf('\n');
  return new Error(`Invalid linker script at ${line}:${column}: ${message}`);
};

/** Reject Lezer recovery nodes instead of silently accepting malformed scripts. */
const assertValidSyntax = (text: string, root: SyntaxNode): void => {
  const cursor = root.cursor();
  do {
    if (cursor.type.isError) throw scriptError(text, cursor.node, 'unexpected token');
  } while (cursor.next());
};

/** Read a required named child as source text. */
const readRequiredText = (text: string, node: SyntaxNode, name: string): string => {
  const child = node.getChild(name);
  if (!child) throw scriptError(text, node, `expected ${name}`);
  return text.slice(child.from, child.to);
};

/** Parse an unsigned integer with an optional binary K, M, or G suffix. */
const parseNumber = (text: string): bigint => {
  const match = /^(0[xX][0-9A-Fa-f]+|[0-9]+)([KMG])?$/.exec(text);
  if (!match) throw new Error(`Invalid linker script number: ${text}`);
  const digits = match[1]!;
  const value = BigInt(digits) * (NUMBER_SCALES.get(match[2] ?? '') ?? 1n);
  if (BigInt.asUintN(64, value) !== value) {
    throw new Error(`Linker script number is outside the 64-bit address space: ${text}`);
  }
  return value;
};

/** Convert one MEMORY region syntax node to its semantic representation. */
const readMemoryRegion = (text: string, node: SyntaxNode): MemoryRegion => {
  const numbers = node.getChildren('Number');
  const origin = numbers[0];
  const length = numbers[1];
  if (!origin || !length) throw scriptError(text, node, 'expected ORIGIN and LENGTH');
  return {
    name: readRequiredText(text, node, 'Symbol'),
    flags: node.getChild('Flags') ? readRequiredText(text, node, 'Flags') : '',
    origin: parseNumber(text.slice(origin.from, origin.to)),
    length: parseNumber(text.slice(length.from, length.to)),
  };
};

/** Convert one output section syntax node to its semantic representation. */
const readOutputSection = (text: string, node: SyntaxNode): OutputSectionDef => {
  const address = node.getChild('Address');
  const region = node.getChild('Region');
  return {
    name: readRequiredText(text, node, 'Symbol'),
    noLoad: node.getChild('NoLoad') !== null,
    region: region ? readRequiredText(text, region, 'Symbol') : null,
    patterns: node
      .getChildren('InputSection')
      .map((inputSection) => readRequiredText(text, inputSection, 'Pattern')),
    address: address ? parseNumber(readRequiredText(text, address, 'Number')) : null,
  };
};

/** Parse a minimal GNU ld-compatible linker script into placement metadata. */
export const parseLinkerScript = (text: string): LinkerScript => {
  const tree = linkerScriptParser.parse(text);
  assertValidSyntax(text, tree.topNode);

  let entry = '_start';
  const regions: MemoryRegion[] = [];
  const sections: OutputSectionDef[] = [];
  for (let child = tree.topNode.firstChild; child; child = child.nextSibling) {
    if (child.name === 'Entry') entry = readRequiredText(text, child, 'Symbol');
    if (child.name === 'Memory') {
      regions.push(
        ...child.getChildren('MemoryRegion').map((region) => readMemoryRegion(text, region))
      );
    }
    if (child.name === 'Sections') {
      sections.push(
        ...child.getChildren('OutputSection').map((section) => readOutputSection(text, section))
      );
    }
  }
  return { entry, regions, sections };
};
