# Contributing to risc-v-asm

Thanks for your interest in improving `risc-v-asm`. This guide covers the
development environment, the validation workflow, and what a pull request is
expected to contain. For the detailed engineering contract — module boundaries,
export rules, naming, and the instruction-registry design — read
[`AGENTS.md`](./AGENTS.md); it is binding for everyone, not just agents.

## Requirements

- **Node.js 24.2 or newer.** The package is ESM-only and uses `import.meta.main`.
- No native toolchain, C compiler, or system RISC-V binutils are needed. The
  assembler and linker are pure TypeScript.

```sh
git clone https://github.com/raymond-lam/risc-v-asm-node.git
cd risc-v-asm-node
npm install
```

## Commands

| Command              | What it does                                                      |
| -------------------- | ----------------------------------------------------------------- |
| `npm test`           | Run the colocated `node:test` suites with `tsx`                   |
| `npm run check`      | The full gate: format check, lint, type-check, and tests          |
| `npm run fix`        | Auto-format and apply lint fixes                                  |
| `npm run coverage`   | c8 coverage report in `coverage/` (advisory, never gates a build) |
| `npm run build`      | Rebuild `dist/` (declaration bundle + esbuild output)             |
| `npm run format`     | Prettier only                                                     |
| `npm run lint`       | Oxlint only                                                       |
| `npm run type-check` | `tsc --noEmit` only                                               |

**Run `npm run check` before opening a pull request.** It runs the same format,
lint, type-check, and test checks CI runs, and it is not optional: a change that
passes tests but fails lint or format is not ready. Run `npm run build` as well
when the change touches public types or the package entry points.

Do not gate work on `npm run coverage`. Coverage numbers are advisory, and they
are unreliable for `src/assemble/instructions/` because the whole
`INSTRUCTION_MAP` literal is attributed to module load.

## Trying the CLI from source

The `bin` field points at `dist/`, so use the source entry point directly while
developing:

```sh
node --import tsx --conditions @risc-v-asm/source src/bin.ts as --mno-relax -o program.o program.s
node --import tsx --conditions @risc-v-asm/source src/bin.ts ld -o program program.o
```

`--mno-relax` is required: linker relaxation is not implemented, so the flag is
an explicit acknowledgement rather than a no-op. The library entry point is
`src/index.ts` (`assemble` and `link`).

## Repository layout

```
src/
├── index.ts          public barrel: assemble, link, LinkOptions
├── bin.ts            CLI entry: `as` and `ld` subcommands
├── elf.ts            shared ELF64 constants and serializers
├── relocation.ts     shared relocation constants and types
├── utils/            leaf helpers (align, bytes, integer, string)
├── assemble/         parse → layout → encode → ELF64 ET_REL writer
└── link/             decode → resolve → place → relocate → ET_EXEC writer
testing/              shared test helpers (`#testing/elf`, `#testing/stream`)
```

Two rules that catch most newcomers:

- **Imports are always `#` package specifiers**, never relative paths, in source,
  tests, and helpers.
- **Every directory with an `index.ts` is a package.** Modules inside it other
  than the barrel are private to that package; tests are the one exemption.

## Adding an instruction

`INSTRUCTION_MAP` in `src/assemble/instructions/instruction-map.ts` is the sole
registry of mnemonic-to-encoding metadata. Adding an instruction means adding
one entry with:

- `encode` — a variadic encoder from `formats.ts`/`canonical.ts`/`pseudo.ts`.
- `instructionSize` — a fixed byte size, or a function for variable-length
  pseudo-instructions.
- `signatures` — which source operands map to which encoder arguments, including
  relocation and address-bit distribution.
- `requires` — the ISA extension atoms that must be enabled for `-march`.

The registry drives operand parsing, sizing, relocation selection, and `-march`
enforcement, so no other file needs to learn the mnemonic. Keep it table-driven:
no per-mnemonic encode helpers, no second registry, no mnemonic switches. Never
remove an existing mnemonic.

## Tests

- Tests are **colocated** with the code: `src/**/*.test.ts`.
- Use `node:test` with `node:assert/strict`.
- Shared helpers live in `testing/` and are imported as `#testing/elf` and
  `#testing/stream`.
- **Encoder tests assert exact bytes.** Compare against
  `INSTRUCTION_MAP.get(mnemonic)!.encode(...)` or a byte literal; do not weaken
  them to length-only checks. Length checks are acceptable only for composite
  scenarios whose bytes are already covered by an encoder-level test.
- **Add a regression test with every bug fix.**
- Use `mkdtemp(join(tmpdir(), ...))` for tests that create files, and spawn
  `process.execPath` (never `npx`) in CLI tests.

## Pull requests

1. Branch from `main` and keep the change focused.
2. Run `npm run check`; run `npm run build` if public types or entry points
   changed.
3. Update `README.md` when user-visible behavior changes, and `AGENTS.md` when a
   convention or module boundary changes.
4. Open the pull request against `main` describing the change and the
   validation you ran.

CI runs formatting, lint, and type-check on Ubuntu, plus build and tests on
Ubuntu, macOS, and Windows (Node 26). The coverage workflow runs on pull
requests and pushes to `main` and uploads to Coveralls. A release publishes the
package, so `dist/` must always be buildable — never hand-edit it.

## Reporting issues

Open an issue at
<https://github.com/raymond-lam/risc-v-asm-node/issues> with:

- a minimal reproducer (assembly source, or object files for linker bugs),
- the exact command you ran,
- what you expected and what you got.

Please state the version (`risc-v-asm as --version`) and your Node.js version.
