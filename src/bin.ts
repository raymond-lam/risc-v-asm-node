#!/usr/bin/env node
/* Copyright 2026 Raymond Lam
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 */

import { Command, CommanderError } from 'commander';
import { createAsCommand } from '#assemble/bin';
import { createLdCommand } from '#link/bin';

/**
 * Normalize supported GNU-style one-dash and joined options to long options.
 *
 * @param argv - Raw command-line arguments, including the executable and script.
 * @returns Arguments with supported forms expanded for Commander.
 */
const normalizeArguments = (argv: readonly string[]): string[] =>
  argv.flatMap((arg, index) => {
    if (index < 2) return [arg];
    if (arg === '-version') return ['--version'];
    // One-dash long option: -mno-relax → --mno-relax, -march=VALUE → --march=VALUE
    if (/^-[A-Za-z][A-Za-z0-9_=\-]+$/.test(arg)) return [`--${arg.slice(1)}`];
    // Joined short option + value: -oFILE → -o FILE
    if (/^-[^-].+$/.test(arg)) return [arg.slice(0, 2), arg.slice(2)];
    return [arg];
  });

/**
 * Treat a closed stdout as a successful early exit.
 *
 * `risc-v-asm as -o - file | head` closes the pipe while output is still
 * streaming; without a listener that EPIPE arrives as an unhandled `error`
 * event and kills the process with a stack trace.
 */
const exitOnClosedStdout = (): void => {
  process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') {
      process.exit(0);
    }
    throw error;
  });
};

/**
 * Create the root command and attach the assembler subcommand.
 *
 * @returns The configured Commander program.
 */
const createProgram = (): Command => {
  const program = new Command();
  program.name('risc-v-asm').description('RISC-V assembler and linker for ELF64 object files.');

  program.addCommand(createAsCommand());
  program.addCommand(createLdCommand());
  return program;
};

/**
 * Run the CLI: parse arguments and delegate to the appropriate subcommand.
 *
 * @param argv - Command-line arguments, defaulting to the current process arguments.
 * @returns The process exit code.
 */
const runCli = async (argv: readonly string[] = process.argv): Promise<number> => {
  exitOnClosedStdout();
  const program = createProgram();
  try {
    await program.parseAsync(normalizeArguments(argv), { from: 'node' });
    return 0;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode;
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`risc-v-asm: error: ${message}\n`);
    return 1;
  }
};

if (import.meta.main) process.exitCode = await runCli(process.argv);
