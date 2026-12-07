/* Copyright 2026 Raymond Lam
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 */

// CLI subcommand for the linker.  This module is the CLI exception: it may
// deep-import from sibling modules within the link package.

import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { readFile, rename, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { Command } from 'commander';
import { link } from '#link/index';
import packageMetadata from '#package.json' with { type: 'json' };

const VERSION = packageMetadata.version;

const TARGET_HELP = `RISC-V linker options:
  -o, --output FILE          output file (default: a.out)
  -e, --entry SYMBOL         set entry point symbol (default: _start)
  -Ttext ADDRESS             set .text base address (default: 0x10000)
  -Tdata ADDRESS             set .data base address
  -T FILE                    use FILE as a linker script
  --defsym SYM=VAL           define an absolute symbol
  --no-undefined             reject unresolved symbols (default)
  --allow-undefined          allow unresolved symbols
`;

/** Accumulate repeated Commander option values. */
const collect = (value: string, previous: string[]): string[] => [...previous, value];

/** Options accepted by the ld subcommand. */
type LdOptions = Readonly<{
  output: string;
  entry?: string;
  Ttext?: string;
  Tdata?: string;
  script?: string;
  defsym: string[];
  noUndefined?: boolean;
  allowUndefined?: boolean;
  targetHelp?: boolean;
}>;

/** Parse a nonnegative unsigned 64-bit address. */
const parseAddress = (text: string, description: string): bigint => {
  let value: bigint;
  try {
    value = BigInt(text);
  } catch {
    throw new Error(`Invalid ${description}: ${text}`);
  }
  if (value < 0n || BigInt.asUintN(64, value) !== value) {
    throw new Error(`${description} is outside the 64-bit address space: ${text}`);
  }
  return value;
};

/**
 * Parse a --defsym value into a name/address pair.
 *
 * @param definition - Raw `symbol=value` string.
 * @returns The symbol name and its numeric value.
 * @throws Error if the definition is malformed.
 */
const parseDefsym = (definition: string): [string, bigint] => {
  const eq = definition.indexOf('=');
  if (eq < 1) {
    throw new Error(`--defsym expects symbol=value, got "${definition}"`);
  }
  const name = definition.slice(0, eq);
  return [name, parseAddress(definition.slice(eq + 1), `--defsym value for "${name}"`)];
};

/**
 * Run the linker on the given input files.
 *
 * @param files - Input object file paths.
 * @param options - Parsed CLI options.
 * @returns The process exit code.
 */
const runLink = async (files: readonly string[], options: LdOptions): Promise<number> => {
  if (options.targetHelp) {
    process.stdout.write(TARGET_HELP);
    return 0;
  }

  if (files.length === 0) {
    throw new Error('No input files');
  }

  // Parse --defsym values.
  const defsym = new Map<string, bigint>();
  for (const def of options.defsym) {
    const [name, value] = parseDefsym(def);
    defsym.set(name, value);
  }

  // Parse address overrides.
  const textStart =
    options.Ttext !== undefined ? parseAddress(options.Ttext, '-Ttext address') : undefined;
  const dataStart =
    options.Tdata !== undefined ? parseAddress(options.Tdata, '-Tdata address') : undefined;

  const allowUndefined = options.allowUndefined === true;

  const script = options.script !== undefined ? await readFile(options.script, 'utf8') : undefined;

  const bytes = link(files, {
    entry: options.entry,
    textStart,
    dataStart,
    defsym: defsym.size > 0 ? defsym : undefined,
    allowUndefined,
    script,
  });

  if (options.output === '-') {
    for await (const chunk of bytes) process.stdout.write(chunk);
    return 0;
  }

  // Stage into a sibling file and rename on success, so a failed link neither
  // creates an empty executable nor truncates an existing output file.
  const staging = `${options.output}.${randomUUID()}.tmp`;
  try {
    await pipeline(Readable.from(bytes), createWriteStream(staging));
    await rename(staging, options.output);
  } catch (error) {
    await rm(staging, { force: true });
    throw error;
  }
  return 0;
};

/**
 * Create and configure the Commander `ld` subcommand.
 *
 * @returns The configured Commander subcommand.
 */
export const createLdCommand = (): Command => {
  const ldCommand = new Command('ld')
    .description('Link RISC-V ELF64 object files into a static executable.')
    .usage('[options] file...')
    .argument('[file...]', 'ELF64 ET_REL object files to link')
    .option('-o, --output <file>', 'output file; - writes stdout', 'a.out')
    .option('-e, --entry <symbol>', 'entry point symbol (default: _start)')
    .option('--Ttext <address>', 'set .text base address (default: 0x10000)')
    .option('--Tdata <address>', 'set .data base address')
    .option('-T, --script <file>', 'use a GNU ld-compatible linker script')
    .option('--defsym <symbol=value>', 'define an absolute symbol', collect, [])
    .option('--no-undefined', 'reject unresolved symbols (default)')
    .option('--allow-undefined', 'allow unresolved symbols')
    .option('--target-help', 'print RISC-V linker options')
    .version(VERSION, '--version', 'print version and exit')
    .exitOverride()
    .configureOutput({
      writeOut: (text) => process.stdout.write(text),
      writeErr: (text) => process.stderr.write(text),
    })
    .action(async (files: string[]) => {
      const options = ldCommand.opts<LdOptions>();
      await runLink(files, options);
    });

  return ldCommand;
};
