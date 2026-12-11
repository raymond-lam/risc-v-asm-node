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

/**
 * Integration tests for the `as` subcommand of the CLI.
 *
 * The CLI is spawned as a real process so that argument normalization, option
 * validation, stdin spooling, and file or stdout output are all exercised
 * together. The emitted objects are compared against the same golden bytes the
 * library-level suite uses, which pins the CLI's defaults (arch attributes are
 * emitted unless `--mno-arch-attr` is given).
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  CALLEE_OBJECT,
  CALLEE_SOURCE,
  CALLER_OBJECT,
  CALLER_SOURCE,
  LINK_CROSS_EXEC,
  LINK_DEFSYM_EXEC,
  LINK_SINGLE_EXEC,
  NOP_OBJECT,
  NOP_WITH_ATTRIBUTES_OBJECT,
  RELOCS_SOURCE,
} from '#testing/elf';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));

type CliResult = Readonly<{
  exitCode: number;
  stdout: string;
  stderr: string;
  stdoutBytes: Uint8Array;
}>;

/**
 * Run one CLI subcommand in a child process.
 *
 * @param subcommand - `as` or `ld`.
 * @param args - Arguments after the subcommand.
 * @param stdin - Optional text piped to the child's standard input.
 * @returns The exit code and captured output.
 */
const runCommand = (
  subcommand: string,
  args: readonly string[],
  stdin?: string
): Promise<CliResult> =>
  new Promise((resolve, reject) => {
    // Spawn Node directly with the tsx loader. `npx` resolves to `npx.cmd` on
    // Windows, which spawn() cannot find without a shell.
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', '--conditions', '@risc-v-asm/source', 'src/bin.ts', subcommand, ...args],
      { cwd: REPO_ROOT, stdio: ['pipe', 'pipe', 'pipe'] }
    );
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      const stdoutBytes = new Uint8Array(Buffer.concat(out));
      resolve({
        exitCode: code ?? 1,
        stdout: new TextDecoder().decode(stdoutBytes),
        stderr: Buffer.concat(err).toString('utf8'),
        stdoutBytes,
      });
    });
    child.stdin.end(stdin ?? '');
  });

/**
 * Run `as` in a child process.
 *
 * `--mno-relax` is injected because relaxation is unimplemented and the CLI
 * rejects its absence.
 *
 * @param args - Arguments after the `as` subcommand.
 * @param stdin - Optional text piped to the child's standard input.
 * @returns The exit code and captured output.
 */
const runCli = (args: readonly string[], stdin?: string): Promise<CliResult> =>
  runCommand('as', ['--mno-relax', ...args], stdin);

/**
 * Run `ld` in a child process.
 *
 * @param args - Arguments after the `ld` subcommand.
 * @returns The exit code and captured output.
 */
const runLd = (args: readonly string[]): Promise<CliResult> => runCommand('ld', args);

test('as assembles a file into the same bytes as the library, arch attributes by default', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-cli-'));
  const source = join(dir, 'nop.s');
  const output = join(dir, 'nop.o');
  await writeFile(source, 'nop\n');

  const result = await runCli(['-o', output, source]);

  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(new Uint8Array(await readFile(output)), NOP_WITH_ATTRIBUTES_OBJECT);
});

test('as omits arch attributes under --mno-arch-attr', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-cli-'));
  const source = join(dir, 'nop.s');
  const output = join(dir, 'nop.o');
  await writeFile(source, 'nop\n');

  const result = await runCli(['--mno-arch-attr', '-o', output, source]);

  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(new Uint8Array(await readFile(output)), NOP_OBJECT);
});

test('as reads stdin and writes the object to stdout with -o -', async () => {
  const result = await runCli(['--mno-arch-attr', '-o', '-'], 'nop\n');

  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(result.stdoutBytes, NOP_OBJECT);
});

test('as rejects an instruction outside --march without writing an object', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-cli-'));
  const source = join(dir, 'mul.s');
  const output = join(dir, 'mul.o');
  await writeFile(source, 'mul x1, x2, x3\n');

  const result = await runCli(['--march=rv64i', '-o', output, source]);

  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /requires extension "m" which is not enabled/);
  await assert.rejects(readFile(output), /ENOENT/);
  assert.deepEqual((await readdir(dir)).sort(), ['mul.s']);
});

test('as leaves an existing output file untouched when assembly fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-cli-'));
  const source = join(dir, 'mul.s');
  const output = join(dir, 'out.o');
  await writeFile(source, 'mul x1, x2, x3\n');
  await writeFile(output, 'previous object');

  const result = await runCli(['--march=rv64i', '-o', output, source]);

  assert.equal(result.exitCode, 1);
  assert.equal(await readFile(output, 'utf8'), 'previous object');
  assert.deepEqual((await readdir(dir)).sort(), ['mul.s', 'out.o']);
});

test('as requires the explicit --mno-relax override', async () => {
  const result = await runCommand('as', ['-o', '-'], 'nop\n');

  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Linker relaxation is not implemented; use -mno-relax/);
});

test('as accepts GNU-default no-op machine options together', async () => {
  const result = await runCli(
    ['--mlittle-endian', '--mno-csr-check', '--fno-pic', '--march-attr', '-o', '-'],
    'nop\n'
  );

  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(result.stdoutBytes, NOP_WITH_ATTRIBUTES_OBJECT);
});

test('as rejects unregistered unsupported machine options as unknown options', async () => {
  for (const option of ['--mrelax', '--mcsr-check', '--mbig-endian']) {
    const result = await runCli([option]);

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, new RegExp(`error: unknown option '${option}'`));
  }
});

test('ld links object files into the expected executable', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-ld-'));
  const caller = join(dir, 'caller.o');
  const callee = join(dir, 'callee.o');
  const output = join(dir, 'prog');
  await writeFile(caller, CALLER_OBJECT);
  await writeFile(callee, CALLEE_OBJECT);

  const result = await runLd(['-e', 'entry', '-o', output, caller, callee]);

  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(new Uint8Array(await readFile(output)), LINK_CROSS_EXEC);
});

test('ld applies --defsym to an unresolved reference', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-ld-'));
  const caller = join(dir, 'caller.o');
  const output = join(dir, 'prog');
  await writeFile(caller, CALLER_OBJECT);

  const result = await runLd(['-e', 'entry', '--defsym', 'other=0x20000', '-o', output, caller]);

  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(new Uint8Array(await readFile(output)), LINK_DEFSYM_EXEC);
});

test('ld leaves no output file when linking fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-ld-'));
  const caller = join(dir, 'caller.o');
  const output = join(dir, 'prog');
  await writeFile(caller, CALLER_OBJECT);

  const result = await runLd(['-e', 'entry', '-o', output, caller]);

  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /Undefined symbol: other/);
  await assert.rejects(readFile(output), /ENOENT/);
  assert.deepEqual((await readdir(dir)).sort(), ['caller.o']);
});

test('as then ld turns a source file into the expected executable', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-pipeline-'));
  const source = join(dir, 'relocs.s');
  const object = join(dir, 'relocs.o');
  const executable = join(dir, 'prog');
  await writeFile(source, RELOCS_SOURCE);

  const assembled = await runCli(['-o', object, source]);
  assert.equal(assembled.exitCode, 0, assembled.stderr);
  const linked = await runLd(['-e', 'entry', '-o', executable, object]);
  assert.equal(linked.exitCode, 0, linked.stderr);

  assert.deepEqual(new Uint8Array(await readFile(executable)), LINK_SINGLE_EXEC);
});

test('as then ld links two separately assembled files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-pipeline-'));
  const callerSource = join(dir, 'caller.s');
  const calleeSource = join(dir, 'callee.s');
  const callerObject = join(dir, 'caller.o');
  const calleeObject = join(dir, 'callee.o');
  const executable = join(dir, 'prog');
  await writeFile(callerSource, CALLER_SOURCE);
  await writeFile(calleeSource, CALLEE_SOURCE);

  assert.equal((await runCli(['-o', callerObject, callerSource])).exitCode, 0);
  assert.equal((await runCli(['-o', calleeObject, calleeSource])).exitCode, 0);
  const linked = await runLd(['-e', 'entry', '-o', executable, callerObject, calleeObject]);

  assert.equal(linked.exitCode, 0, linked.stderr);
  assert.deepEqual(new Uint8Array(await readFile(executable)), LINK_CROSS_EXEC);
});

// The child's writes must fail with EPIPE after the parent closes the read end.
// Windows pipe-close semantics differ enough that the race is not worth risking
// a flaky CI leg; the listener itself is platform-agnostic.
test(
  'as exits quietly when the stdout reader goes away',
  { skip: process.platform === 'win32' },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'risc-v-asm-epipe-'));
    const source = join(dir, 'big.s');
    const lines = ['.text', '.globl _start', '_start:'];
    for (let i = 0; i < 20_000; i++) lines.push(`  addi a0, a0, ${i % 2048}`);
    await writeFile(source, `${lines.join('\n')}\n`);

    const result = await new Promise<Readonly<{ code: number | null; stderr: string }>>(
      (resolve, reject) => {
        const child = spawn(
          process.execPath,
          [
            '--import',
            'tsx',
            '--conditions',
            '@risc-v-asm/source',
            'src/bin.ts',
            'as',
            '--mno-relax',
            '-o',
            '-',
            source,
          ],
          { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
        );
        const err: Buffer[] = [];
        child.stderr.on('data', (chunk: Buffer) => err.push(chunk));
        child.on('error', reject);
        child.on('close', (code) => resolve({ code, stderr: Buffer.concat(err).toString('utf8') }));
        // Close the read end before the child starts writing, so every write
        // fails with EPIPE. A consumer such as `head` does the same thing.
        child.stdout.destroy();
      }
    );

    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, '');
  }
);
