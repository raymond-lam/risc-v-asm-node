#!/usr/bin/env node
/* Copyright 2026 Raymond Lam
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 */

/* oxlint-disable func-style -- Async generators cannot be written as arrow functions. */

import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { Command, CommanderError } from 'commander';
import { assemble } from '#index';
import { INSTRUCTION_MAP } from '#instructions';
import packageMetadata from '#package.json' with { type: 'json' };

type WriteSink = { write: (chunk: string | Uint8Array) => void };

type CliIo = Readonly<{
  stdout: WriteSink;
  stderr: WriteSink;
}>;

type CliOptions = Readonly<{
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
}>;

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

/**
 * Every extension atom that appears in any INSTRUCTION_MAP entry's `requires`
 * array.  Used to reject `-march` strings that name unsupported extensions.
 */
const KNOWN_EXTENSIONS: ReadonlySet<string> = ((): ReadonlySet<string> => {
  const atoms = new Set<string>();
  for (const entry of INSTRUCTION_MAP.values()) {
    for (const atom of entry.requires) {
      atoms.add(atom);
    }
  }
  return atoms;
})();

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

  // Always include base 'i' if not already present (every instruction depends on i)
  // Actually, no - if the user specifies e.g. -march=rv64c then we only allow c
  // But rv64c on its own doesn't make sense without i. However per spec, let's
  // just do what gas does: if you specify rv64c, you get just c? Actually gas
  // always implies the base I extension when you specify rv64. Let me check...
  // In gas, rv64gc means g + implied i. Actually rv64 always implies I.
  // Let's be safe: if the user specifies rv64 prefix and doesn't include i,
  // include i as the base. But the spec says to just follow gas implications.
  // In gas, rv64`i`mc => i,m,c. rv64c alone would include i because 64-bit
  // implies I. Let me re-check...
  // Actually in RISC-V, rv64 always implies I. And in gas, if you say rv64c,
  // it includes i. Let's add this rule.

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

  // Strip version suffix from the rest (rv64i2p1 -> i)
  // The base extension might have version digits before other extensions
  // rv64i2p1_m2p0 -> rest = "i2p1_m2p0"
  // Split by underscore and strip versions
  const parts = rest.split('_');
  const atoms: string[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    if (part.length === 0) continue;

    if (i === 0 && part.length > 1) {
      // First part might be compact form: "imc2p1" or just "i2p1"
      // Strip version from the base extension
      // Check if it's a compact base (all single-letter extensions)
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
        // Just a single extension with version
        const stripped = stripVersion(part);
        atoms.push(stripped);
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

  // Expand implications
  const expanded = expandImplications(atoms);

  // Base rv64/rv32 always implies 'i'
  if (!expanded.has('i')) {
    expanded.add('i');
  }

  return expanded;
};

/**
 * Assert that every extension in the given set is known and supported.
 * Unsupported extensions that appear in no INSTRUCTION_MAP entry produce an
 * error naming the unsupported extension and listing supported ones in a
 * compact form.
 *
 * @param isa - The raw ISA string (for error messages).
 * @param extensions - The expanded extension set.
 * @throws Error if any extension is not in KNOWN_EXTENSIONS.
 */
const assertValidMarch = (isa: string, extensions: ReadonlySet<string>): void => {
  const unsupported: string[] = [];
  for (const ext of extensions) {
    if (!KNOWN_EXTENSIONS.has(ext)) {
      unsupported.push(ext);
    }
  }
  if (unsupported.length > 0) {
    const supportedList = [...KNOWN_EXTENSIONS]
      .filter((e) => e !== 's' && e !== 'system' && !INTERNAL_ATOMS.has(e))
      .sort()
      .join(' ');
    throw new Error(
      `Unsupported extension(s) in -march "${isa}": ${unsupported.join(', ')}. ` +
        `Supported extensions: ${supportedList}`
    );
  }
};

const defaultIo: CliIo = {
  stdout: process.stdout,
  stderr: process.stderr,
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
  stdout: process.stdout,
  stderr: process.stderr,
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
 * Normalize supported GNU-style one-dash and joined options to long options.
 *
 * @param argv - Raw command-line arguments, including the executable and script.
 * @returns Arguments with supported forms expanded for Commander.
 */
const normalizeArguments = (argv: readonly string[]): string[] =>
  argv.flatMap((argument, index) => {
    if (index < 2) return [argument];
    if (argument === '-version') return ['--version'];
    // Normalize supported one-dash target defaults to their long forms.
    const machineBool =
      /^(-m(?:little-endian|relax|no-relax|big-endian|arch-attr|no-arch-attr|csr-check|no-csr-check))$/.exec(
        argument
      );
    if (machineBool) return [`--${machineBool[1]!.slice(1)}`];
    // Normalize -march=VALUE to --march=VALUE for Commander.
    const marchArg = /^-march=(.+)$/.exec(argument);
    if (marchArg) return [`--march=${marchArg[1]!}`];
    // Split the joined -oFILE form into separate flag and value arguments.
    if (/^-o.+/.test(argument)) return ['-o', argument.slice(2)];
    if (argument === '-fno-pic') return ['--fno-pic'];
    return [argument];
  });

/**
 * Reject unsupported defaults unless their supported overrides were selected.
 *
 * @param options - Parsed CLI options.
 * @throws Error for the first unsupported default that lacks an explicit override.
 */
const assertValidCliOptions = (options: CliOptions): void => {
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
 * Create and configure the Commander program.
 *
 * @param io - Output sinks used for help, version, and errors.
 * @returns The configured Commander program.
 */
const createProgram = (io: CliIo): Command => {
  const program = new Command();
  program
    .name('risc-v-asm')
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
      writeOut: (text) => io.stdout.write(text),
      writeErr: (text) => io.stderr.write(text),
    });
  return program;
};

/**
 * Run the CLI: parse arguments, assemble source files, and write output.
 *
 * @param argv - Command-line arguments, defaulting to the current process arguments.
 * @param io - Output sinks, defaulting to the process streams.
 * @returns The process exit code.
 */
const runCli = async (
  argv: readonly string[] = process.argv,
  io: CliIo = defaultIo
): Promise<number> => {
  const program = createProgram(io);
  try {
    program.action(async (files: string[]) => {
      const options = program.opts<CliOptions>();
      if (options.targetHelp) {
        io.stdout.write(TARGET_HELP);
        return;
      }
      assertValidCliOptions(options);
      let extensions: ReadonlySet<string> | null = null;
      if (options.march !== undefined) {
        extensions = parseMarch(options.march);
        assertValidMarch(options.march, extensions);
      }
      // Gas emits .riscv.attributes by default; `--mno-arch-attr` opts out.
      const marchAttr = options.mnoArchAttr !== true;
      // When reading stdin, accumulate the text and write it to a temp file
      // so that assemble's two-pass stream can be replayed via file paths.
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
          for await (const chunk of bytes) io.stdout.write(chunk);
          return;
        }
        await pipeline(Readable.from(bytes), createWriteStream(options.output));
      } finally {
        if (tempFile) await safeUnlink([tempFile]);
      }
    });
    await program.parseAsync(normalizeArguments(argv), { from: 'node' });
    return 0;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode;
    const message = error instanceof Error ? error.message : String(error);
    io.stderr.write(`risc-v-asm: error: ${message}\n`);
    return 1;
  }
};

if (import.meta.main) process.exitCode = await runCli(process.argv);
