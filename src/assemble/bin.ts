/* Copyright 2026 Raymond Lam
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 */

import { createWriteStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { Command } from 'commander';
import { assemble, INSTRUCTION_MAP } from '#assemble';
import packageMetadata from '#package.json' with { type: 'json' };

const VERSION = packageMetadata.version;
const TARGET_HELP = `RISC-V options:
  -march=ISA                set architecture (default: no restriction)
  --mlittle-endian           little-endian output (default)
  --mno-relax                disable linker relaxation (required override)
  --march-attr               generate ELF arch attributes (default)
  --mno-arch-attr            do not generate ELF arch attributes
  --mno-csr-check            disable CSR checking (default)
  --fno-pic                  non-position-independent code (default)
  -o, --output FILE          output file (default: a.out)
  --defsym SYM=VAL           define a nonnegative integer absolute symbol
`;

// Non-extension internal atoms used for system/CSR instructions. These are
// not normal RISC-V ISA extensions and are never exposed to -march.
const INTERNAL_ATOMS = new Set([
  's',
  'sdext',
  'smrnmi',
  'ssctr',
  'svinval',
  'system',
  'zalasr',
  'zawrs',
  'zicbo',
  'zicfiss',
  'zicond',
  'zimop',
  'zknd',
  'zkne',
  'zknh',
  'zksed',
  'zksh',
  'zvbb',
  'zvbc',
  'zvfbfmin',
  'zvfbfwma',
  'zvkg',
  'zvkned',
  'zvknha',
  'zvksed',
  'zvksh',
  'zfbfmin',
  'zfhmin',
  'zcmop',
  'zcmp',
  'zcmt',
]);

/**
 * Compact single-letter extension names that gas accepts.  In a compact ISA
 * string (without underscore separators), these single letters are recognized
 * as individual extensions.
 */
const SINGLE_LETTER_EXTENSIONS = new Set(['a', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'm', 'q', 'v']);

/**
 * Strip version suffix from an extension atom.  Version digits appear as
 * digits followed by optional `p` and more digits, e.g. `i2p1`, `m2p0`.
 *
 * @param atom - Raw extension token, possibly with version digits.
 * @returns The extension name without version digits.
 */
const stripVersion = (atom: string): string => atom.replace(/[0-9]+(p[0-9]+)?$/, '');

/**
 * Expand gas implication rules on a set of extension atoms.
 *
 * - `g` → `i, m, a, f, d, zicsr, zifencei`
 * - `d` → `f` (also implies `d`)
 * - Single-letter atoms are kept as-is
 * - `z*` atoms are kept as-is
 *
 * @param atoms - Set of raw (unexpanded) extension atoms.
 * @returns Expanded set with all implications resolved.
 */
const expandImplications = (atoms: Iterable<string>): Set<string> => {
  const expanded = new Set<string>();

  for (const atom of atoms) {
    const stripped = stripVersion(atom);
    if (stripped === 'g') {
      expanded.add('i');
      expanded.add('m');
      expanded.add('a');
      expanded.add('f');
      expanded.add('d');
      expanded.add('zicsr');
      expanded.add('zifencei');
    } else {
      expanded.add(stripped);
    }
  }

  // d => f
  if (expanded.has('d')) {
    expanded.add('f');
  }

  return expanded;
};

/**
 * Parse a `-march=VALUE` ISA string into an expanded set of extension atoms.
 *
 * Supported forms:
 * - rv64imc, rv64gc, rv64i (compact single-letter form)
 * - rv64i_zicsr_zifencei, rv64im_zba_zbb (underscore-separated form)
 * - Version digits accepted and ignored: rv64i2p1_m2p0
 * - rv32 prefix accepted as well (same rules as rv64)
 *
 * @param isa - The raw ISA string from `-march`.
 * @returns Expanded set of extension atoms with implications resolved.
 * @throws Error if the ISA string is malformed.
 */
const parseMarch = (isa: string): ReadonlySet<string> => {
  const trimmed = isa.trim();
  if (trimmed.length === 0) {
    throw new Error(`Malformed -march ISA string: "${isa}"`);
  }

  // Match rv32/rv64 prefix
  const prefixMatch = /^rv(32|64)(.*)$/i.exec(trimmed);
  if (!prefixMatch) {
    throw new Error(`Malformed -march ISA string: "${isa}" — must start with rv32 or rv64`);
  }

  const rest = prefixMatch[2]!;

  const parts = rest.split('_');
  const atoms: string[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (part.length === 0) continue;

    if (i === 0 && part.length > 1) {
      // First part might be compact form: "imc2p1" or just "i2p1"
      const baseMatch = /^([a-z]+?)([0-9].*)?$/i.exec(part);
      if (baseMatch) {
        const letters = baseMatch[1]!;
        // Parse each letter as a separate extension
        for (const ch of letters) {
          if (SINGLE_LETTER_EXTENSIONS.has(ch)) {
            atoms.push(ch);
          } else {
            throw new Error(`Unknown extension "${ch}" in -march "${isa}"`);
          }
        }
      } else {
        atoms.push(stripVersion(part));
      }
    } else {
      // Non-first parts are always individual extensions (z* or single-letter)
      const stripped = stripVersion(part);
      if (stripped.length === 1) {
        if (SINGLE_LETTER_EXTENSIONS.has(stripped)) {
          atoms.push(stripped);
        } else {
          throw new Error(`Unknown extension "${stripped}" in -march "${isa}"`);
        }
      } else {
        atoms.push(stripped);
      }
    }
  }

  if (atoms.length === 0) {
    throw new Error(`Malformed -march ISA string: "${isa}" — no extensions specified`);
  }

  const expanded = expandImplications(atoms);

  // Base rv64/rv32 always implies 'i'
  if (!expanded.has('i')) {
    expanded.add('i');
  }

  return expanded;
};

/**
 * Assert that every extension in the given set is known and supported.
 *
 * @param isa - The raw ISA string (for error messages).
 * @param extensions - The expanded extension set.
 * @param knownExtensions - Every extension atom present in the instruction registry.
 * @throws Error if any extension is not supported.
 */
const assertValidMarch = (
  isa: string,
  extensions: ReadonlySet<string>,
  knownExtensions: ReadonlySet<string>
): void => {
  const unsupported: string[] = [];
  for (const ext of extensions) {
    if (!knownExtensions.has(ext)) {
      unsupported.push(ext);
    }
  }
  if (unsupported.length > 0) {
    const supportedList = [...knownExtensions]
      .filter((e) => e !== 's' && e !== 'system' && !INTERNAL_ATOMS.has(e))
      .sort()
      .join(' ');
    throw new Error(
      `Unsupported extension(s) in -march "${isa}": ${unsupported.join(', ')}. ` +
        `Supported extensions: ${supportedList}`
    );
  }
};

/**
 * Write a string to a temporary file and return its path for later deletion.
 *
 * @param content - The text to write.
 * @returns A promise for the temporary file path.
 */
const spoolToTempFile = async (content: string): Promise<string> => {
  const dest = join(tmpdir(), `risc-v-asm-${randomUUID()}.s`);
  await new Promise<void>((resolve, reject) => {
    const ws = createWriteStream(dest);
    ws.on('error', reject);
    ws.write(content);
    ws.end();
    ws.on('finish', resolve);
    ws.on('close', () => {}); // swallow post-close
  });
  return dest;
};

/**
 * Delete one or more files, silently ignoring ENOENT.
 *
 * @param paths - File paths to remove.
 */
const safeUnlink = async (paths: readonly string[]): Promise<void> => {
  for (const p of paths) {
    try {
      await rm(p, { force: true });
    } catch {
      // Ignore if file is already gone.
    }
  }
};

/**
 * Accumulate repeated Commander option values.
 *
 * @param value - Newly supplied option value.
 * @param previous - Values collected so far.
 * @returns The previous values with the new value appended.
 */
const collect = (value: string, previous: string[]): string[] => [...previous, value];

/**
 * Read the entirety of stdin as a single string.
 *
 * @returns The complete stdin content.
 */
const stdinText = async (): Promise<string> => {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const lines: string[] = [];
  for await (const line of rl) {
    lines.push(line);
  }
  rl.close();
  return lines.join('\n');
};

/**
 * Reject unsupported defaults unless their supported overrides were selected.
 *
 * @param options - Parsed CLI options.
 * @throws Error for the first unsupported default that lacks an explicit override.
 */
const assertValidCliOptions = (options: Parameters<typeof runAssemble>[1]): void => {
  if (options.mrelax) {
    throw new Error('Linker relaxation is not implemented; use -mno-relax');
  }
  if (!options.mnoRelax) {
    throw new Error('Linker relaxation is not implemented; use -mno-relax');
  }
  if (options.mcsrCheck) {
    throw new Error('CSR checking is not implemented; use -mno-csr-check');
  }
  if (options.mbigEndian) {
    throw new Error('Big-endian output is not implemented; use -mlittle-endian');
  }
};

/**
 * Assemble source files into an ELF64 object.
 *
 * @param files - Source file paths.
 * @param options - Parsed CLI options.
 * @param knownExtensions - Extension atoms accepted by the instruction registry.
 * @returns The process exit code.
 */
const runAssemble = async (
  files: readonly string[],
  options: Readonly<{
    output: string;
    mrelax?: boolean;
    mnoRelax?: boolean;
    march?: string;
    marchAttr: boolean;
    mnoArchAttr?: boolean;
    mcsrCheck?: boolean;
    mnoCsrCheck?: boolean;
    mbigEndian?: boolean;
    defsym: string[];
    targetHelp?: boolean;
  }>,
  knownExtensions: ReadonlySet<string>
): Promise<number> => {
  if (options.targetHelp) {
    process.stdout.write(TARGET_HELP);
    return 0;
  }
  assertValidCliOptions(options);
  let extensions: ReadonlySet<string> | null = null;
  if (options.march !== undefined) {
    extensions = parseMarch(options.march);
    assertValidMarch(options.march, extensions, knownExtensions);
  }
  const marchAttr = options.mnoArchAttr !== true;
  let tempFile: string | undefined;
  try {
    const inputFiles =
      files.length === 0 || files.includes('-')
        ? await spoolToTempFile(await stdinText())
        : files.filter((f) => f !== '-');
    tempFile = typeof inputFiles === 'string' ? inputFiles : undefined;

    const bytes =
      typeof inputFiles === 'string'
        ? assemble([inputFiles], {
            defsym: options.defsym,
            marchAttr,
            extensions,
          })
        : assemble(inputFiles, {
            defsym: options.defsym,
            marchAttr,
            extensions,
          });

    if (options.output === '-') {
      for await (const chunk of bytes) process.stdout.write(chunk);
      return 0;
    }
    // Stage into a sibling file and rename on success, so a failed run neither
    // creates an empty object nor truncates an existing output file.
    const staging = `${options.output}.${randomUUID()}.tmp`;
    try {
      await pipeline(Readable.from(bytes), createWriteStream(staging));
      await rename(staging, options.output);
    } catch (error) {
      await safeUnlink([staging]);
      throw error;
    }
    return 0;
  } finally {
    if (tempFile) await safeUnlink([tempFile]);
  }
};

/**
 * Create and configure the Commander `as` subcommand.
 *
 * @returns The configured Commander subcommand.
 */
export const createAsCommand = (): Command => {
  const knownExtensions = new Set<string>();
  for (const entry of INSTRUCTION_MAP.values()) {
    for (const atom of entry.requires) {
      knownExtensions.add(atom);
    }
  }

  const asCommand = new Command('as')
    .description('Assemble RISC-V assembly into ELF64 object files (975+ mnemonics).')
    .usage('[options] [file...]')
    .argument('[file...]', 'assembly source files')
    .option('-o, --output <objfile>', 'output file; - writes stdout', 'a.out')
    .option('--mlittle-endian', 'little-endian output (default)')
    .option('--mrelax', 'linker relaxation (not implemented); use --mno-relax')
    .option('--mno-relax', 'disable linker relaxation (required override)')
    .option('--march <arch>', 'set architecture (default: no restriction)')
    .option('--march-attr', 'generate ELF arch attributes (default)')
    .option('--mno-arch-attr', 'do not generate ELF arch attributes')
    .option('--mcsr-check', 'CSR checking (not implemented); use --mno-csr-check')
    .option('--mno-csr-check', 'disable CSR checking (default)')
    .option('--mbig-endian', 'big-endian output (not implemented); use --mlittle-endian')
    .option('--fno-pic', 'non-position-independent code (default)')
    .option('--defsym <symbol=value>', 'define an integer symbol', collect, [])
    .option('--target-help', 'print RISC-V target options')
    .version(VERSION, '--version', 'print version and exit')
    .exitOverride()
    .configureOutput({
      writeOut: (text) => process.stdout.write(text),
      writeErr: (text) => process.stderr.write(text),
    })
    .action(async (files: string[]) => {
      const options = asCommand.opts<Parameters<typeof runAssemble>[1]>();
      await runAssemble(files, options, knownExtensions);
    });

  return asCommand;
};
