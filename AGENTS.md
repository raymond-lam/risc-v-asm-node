# AGENTS.md — risc-v-asm coding guide

This file is the contract for anyone (human or agent) changing this repository.
It describes what the project is, how it is structured, the conventions that are
enforced, and the design preferences that are not machine-enforced but still
binding.

> **Human contributors:** start with [`CONTRIBUTING.md`](./CONTRIBUTING.md) for
> setup, the validation workflow, and the pull-request process. This file is the
> detailed engineering contract that sits behind it.

---

## 1. Project purpose

`risc-v-asm` is a TypeScript library and CLI that assembles RISC-V source into
**ELF64 ET_REL** object files and statically links those objects into **ELF64
ET_EXEC** executables.

It provides:

- **975 instruction encoders** across RV64I and the M, A, F, D, Q, C, H, V,
  `Z*`, and `S*` extension families, including compressed, bit-manipulation,
  crypto, and vector instructions, plus common pseudo-instructions.
- A streaming, two-pass parser with per-section label cursors, unique digit-only
  labels, alignment padding, pseudo-instruction expansion, and duplicate-label
  detection. Gas-style directional numeric-label references are not implemented.
- Data directives (`.byte`, `.half`, `.word`, `.dword`, `.string`, `.zero`,
  `.align`, and friends) and multi-section output (`.text`, `.data`, `.rodata`,
  `.bss`, plus arbitrary named sections).
- Per-section `R_RISCV_*` relocations (a `.rela.<section>` for any content
  section that needs one), `%hi`/`%lo`/`%pcrel_hi`/`%pcrel_lo` operators, and an
  ELF64 ET_REL writer with optional `.riscv.attributes`.
- Random-access ET_REL decoding from paths or in-memory bytes, full-64-bit
  `bigint` addresses and offsets, strong/weak symbol resolution, section
  placement and relocation, and an ELF64 ET_EXEC writer.
- A minimal GNU-ld-compatible script package supporting `ENTRY`, `MEMORY`,
  `SECTIONS`, wildcard input-section patterns, explicit addresses, `NOLOAD`,
  and region assignment.

It is **not** a full GNU assembler. Absent by design:

- Linker relaxation (`R_RISCV_RELAX`, `R_RISCV_ALIGN`).
- `.include`, `.file`, `.type`, `.size`, `.fill`, `.set`, and general expression
  evaluation.
- Debug information, PIC/shared-library output, dynamic linking, big-endian output.
- CSR privilege, read/write, or accessibility checking (CSR **names** are
  resolved for encoding).
- RV32-only encodings (the target is RV64).

---

## 2. Required environment

- **Node.js >= 24.2** (`package.json` `engines.node`; needed for `import.meta.main`).
- **`"type": "module"`**; no CommonJS dual-publishing.
- **TypeScript 7** (`^7.0.2`) with `target: ES2022` and `module: ESNext`.
- **Package-import `#` specifiers** everywhere — `#assemble`, `#assemble/encode`,
  `#assemble/parse`, `#assemble/instructions`, `#assemble/elf`,
  `#assemble/layout`, `#assemble/source`, `#relocation`, `#elf`, `#link`,
  `#link/elf`, `#link/script`, `#utils/*`, `#testing/*`. There are no relative
  imports in source, tests, or test helpers.
- **`moduleResolution: "bundler"`**; `tsconfig.json` maps `#*` → `./src/*` and
  `#testing/*` → `./testing/*`. Wildcard paths cannot reach a directory, so
  package roots (`#assemble`, `#assemble/encode`, `#assemble/parse`,
  `#assemble/instructions`, `#elf`, `#link`, `#link/elf`, `#link/script`) are
  explicit entries in the `package.json` `imports` map.
- **Commander** (`^15.0.0`) drives the CLI. **Lezer** (`@lezer/common`,
  `@lezer/generator`, `@lezer/lr`) parses linker scripts.

---

## 3. Canonical validation commands

| Command            | What it runs                                                                          |
| ------------------ | ------------------------------------------------------------------------------------- |
| `npm run check`    | `format:check` + `lint` + `type-check` + `test` (the full gate)                       |
| `npm run fix`      | `format` + `lint:fix` (auto-format and fix lint)                                      |
| `npm test`         | `tsx --conditions @risc-v-asm/source --test "src/**/*.test.ts"` (colocated node:test) |
| `npm run coverage` | `c8` running the test suite; writes `coverage/lcov.info` and `coverage/index.html`    |
| `npm run build`    | `rimraf dist` + `build:types` (rolldown declarations) + `build:bundle` (esbuild JS)   |

`check` breakdown:

1. **`format:check`** — Prettier (`semi`, `singleQuote`, `trailingComma: es5`,
   `tabWidth: 2`, `printWidth: 100`, `arrowParens: always`).
2. **`lint`** — Oxlint with strict type-safety rules, import-boundary
   enforcement, and `func-style: expression`.
3. **`type-check`** — `tsc --noEmit` with `strict`, `noUncheckedIndexedAccess`,
   `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`.
4. **`test`** — node:test via `tsx` with the `@risc-v-asm/source` condition,
   which resolves `#` imports to source `.ts`.

Tests are **colocated** at `src/**/*.test.ts`. Shared helpers live in `testing/`.

CI is split between two workflows. `.github/workflows/ci.yml` runs on pull
requests to `main`: format, lint, and type-check jobs use Ubuntu with Node 26,
while build and test jobs cover Ubuntu, macOS, and Windows on Node 26.
`.github/workflows/coverage.yml` runs the coverage job on Ubuntu with Node 26
for pull requests and pushes to `main`, uploads `coverage/lcov.info` to
Coveralls, and attaches the HTML report as an artifact. The push trigger
provides each PR with a `main` baseline.

`npm run coverage` is **not** part of `check` and never gates a build. It runs
the same test files under `c8` using `node --import tsx`, reporting `text` +
`html` + `lcov` into the gitignored `coverage/` directory; raw coverage data
goes to `node_modules/.cache/c8`. It uses `--all --src=src` so a module no test
imports is reported at 0% instead of vanishing, and excludes `**/*.test.ts`
and `testing/**`. The project uses `c8` rather than Node's built-in test
coverage.

Coverage numbers are **advisory, and unreliable for
`src/assemble/instructions/`**: each encoder is a short arrow inside one large
`INSTRUCTION_MAP` literal, so V8 attributes the whole initializer to the module
load. A run that assembles nothing still reports `canonical.ts` at ~99% lines
and 100% functions. Trust line/branch coverage for `parse/`, `encode/`, `link/`,
and the ELF writers; do not gate thresholds on the instruction registry.

**Always run `npm run check` before claiming success.** Do not substitute a
subset. Run `npm run build` when the change touches public types or entry points.

---

## 4. Repository architecture and package boundaries

```
src/
├── index.ts                 # Public barrel — assemble, link, and LinkOptions
├── bin.ts                   # Executable entry, CLI with `as` and `ld` subcommands
├── elf.ts                   # Shared ELF64 constants and byte serializers
├── relocation.ts            # Leaf: relocation constants/types; BRANCH/JAL values are private
├── utils/
│   ├── align.ts             # Generic byte-alignment helper
│   ├── bytes.ts             # Little-endian integer serializers and decoders
│   ├── integer.ts           # parseIntegerLiteral
│   └── string.ts            # Quote-aware comment/separator/operand/string helpers
├── assemble/                # Assembler package
│   ├── index.ts             # Orchestrator: AssembleOptions + assemble() generator
│   ├── bin.ts               # `as` subcommand and -march parsing
│   ├── elf.ts               # ELF64 ET_REL writer
│   ├── layout.ts            # summarizeLayout, defsym, and assembler section model
│   ├── source.ts            # SourceLine model, textLines, and fileLines (leaf)
│   ├── encode/              # Package: statements → section bytes (barrel: #assemble/encode)
│   │   ├── index.ts         # The `encode` async generator (statements → bytes)
│   │   └── operands.ts      # resolveOperands, resolveRegister-adjacent encoding
│   ├── instructions/        # Package: instruction registry + encoders (barrel: #assemble/instructions)
│   │   ├── index.ts         # Package barrel — INSTRUCTION_MAP and signature types
│   │   ├── instruction-map.ts # The sole mnemonic→encoding registry
│   │   ├── formats.ts       # Encoder primitives (R/I/S/B/J/U/V/…)
│   │   ├── canonical.ts     # Standard RV64I/RV64M encoders
│   │   └── pseudo.ts        # Pseudo-instruction expansion encoders
│   └── parse/               # Package: source → semantic, placed statements (barrel: #assemble/parse)
│       ├── index.ts         # Streaming parser; named `parse`
│       ├── instructions.ts  # Mnemonic/operand parsing, signature selection, %hi/%lo parsing
│       ├── placement.ts     # Instruction sizing, references, relocation construction
│       ├── directives.ts    # Directive payload extraction and placement
│       ├── labels.ts        # Label extraction and symbol-name patterns
│       ├── registers.ts     # Integer-register and CSR name→number tables (leaf)
│       └── types.ts         # Cycle-breakers only: DataOperand, DirectiveStatement,
│                            # LabelsStatement, Statement
└── link/                    # Linker package (barrel: #link)
    ├── index.ts             # link() orchestrator and LinkOptions
    ├── bin.ts               # `ld` subcommand
    ├── source.ts            # Random-access file and in-memory binary sources
    ├── resolve-symbols.ts  # Cross-object symbol resolution (default: resolveSymbols)
    ├── placement.ts         # Section merging and virtual-address placement
    ├── relocate.ts          # R_RISCV_* relocation application (default: relocate)
    ├── elf/                 # ELF package (barrel: #link/elf)
    │   ├── index.ts         # decode + writeExec + Input* type re-exports
    │   ├── types.ts         # Shared InputObject/InputSection/InputSymbol model
    │   ├── decode.ts        # ELF64 ET_REL decoder
    │   └── write.ts         # ELF64 ET_EXEC writer
    └── script/              # Linker-script package (barrel: #link/script)
        ├── index.ts         # Package barrel
        ├── parse.ts         # GNU ld-compatible linker-script parser
        └── patterns.ts      # Input-section wildcard matching
```

### Dependency direction

```
relocation.ts (leaf)
assemble/parse/registers.ts (leaf)
assemble/source.ts (leaf)
utils/ (leaves)
        │
        ├── elf.ts ─────────────────► utils/
        ├── assemble/instructions/ ──► relocation.ts
        ├── assemble/parse/ ────────► instructions/, relocation.ts, source.ts, utils/
        ├── assemble/layout.ts ─────► assemble/parse/, utils/
        ├── assemble/encode/ ───────► assemble/parse/, instructions/, relocation.ts, source.ts, utils/
        ├── assemble/elf.ts ────────► elf.ts, assemble/layout.ts, assemble/parse/ (types), utils/
        ├── assemble/index.ts ──────► assemble/encode/, layout.ts, elf.ts, parse/, source.ts
        ├── assemble/bin.ts ────────► assemble/index.ts
        ├── link/elf/types.ts ──────► relocation.ts (InputRelocation type only)
        ├── link/elf/decode.ts ─────► elf.ts, link/source.ts, link/elf/types.ts, relocation.ts, utils/
        ├── link/elf/write.ts ──────► elf.ts, utils/, link/placement.ts, link/resolve-symbols.ts
        ├── link/source.ts ─────────► utils/
        ├── link/resolve-symbols.ts ─► elf.ts, link/elf/ (types only)
        ├── link/placement.ts ──────► utils/align.ts, elf.ts, link/elf/, link/script/
        ├── link/script/parse.ts ───► @lezer (linker-script grammar only)
        ├── link/relocate.ts ───────► elf.ts, relocation.ts, link/elf/, resolve-symbols.ts, placement.ts
        ├── link/index.ts ──────────► link/source.ts, elf/, resolve-symbols.ts, placement.ts, relocate.ts, script/
        ├── index.ts ───────────────► assemble/index.ts, link/index.ts
        └── bin.ts ─────────────────► assemble/bin.ts, link/bin.ts
```

- `relocation.ts`, `assemble/parse/registers.ts`, `assemble/source.ts`, and
  `utils/` are **leaves** (only Node built-ins in `assemble/source.ts`).
- `elf.ts` is a shared low-level module that imports only `utils/`.
- `assemble/elf.ts` depends on `elf.ts` and `assemble/layout.ts`, never the reverse.
- `assemble/encode/` and `assemble/layout.ts` never import an ELF writer or
  `assemble/index.ts`.
- `link/` modules never import `assemble/index.ts` or `assemble/encode/`.
- `#elf` (root `src/elf.ts`) is the **shared low-level constants/serializers**
  module; `#link/elf` is the **linker's ELF package** (input model, ET_REL
  decoder, ET_EXEC writer). They are distinct — do not consolidate them:
  `assemble/elf.ts` depends on `#elf` too.
- `link/elf/types.ts` owns `InputSection`, `InputSymbol`, and `InputObject`;
  neutral `relocation.ts` owns `InputRelocation`; `link/index.ts` owns
  `LinkOptions`.
- `assemble/index.ts` composes the assembler stages; `link/index.ts` composes
  the linker stages.
- No cycles. `assemble/parse/types.ts` breaks the parser/directives cycle;
  `link/elf/types.ts` holds the neutral ET_REL model shared by linker stages.

### Package rule

Every directory with an `index.ts` is a **package** (`assemble/encode/`,
`assemble/parse/`, `assemble/instructions/`, `link/`, `link/elf/`,
`link/script/`). Non-barrel modules in that directory are private outside the
package: they may be imported by siblings through the package namespace
(e.g. `#assemble/encode/operands` from `#assemble/encode/index.ts`) or by `src/**/*.test.ts`
files. Tests are exempt from the sibling-private restriction but must still use
`#` imports. Oxlint generates `no-restricted-imports` entries from the
`src/**/index.ts` discovery in `oxlint.config.ts`.

### `types.ts` rule

A `types.ts` module contains **only** a model that must be shared by several
stages without creating circular imports. Today there are two:

- `src/assemble/parse/types.ts`: `DataOperand`, `DirectiveStatement`,
  `LabelsStatement`, and `Statement` (`Statement` imports
  `InstructionStatement` from `#assemble/parse/instructions`).
- `src/link/elf/types.ts`: `InputObject`, `InputSection`, and `InputSymbol`.
  `InputRelocation` lives in neutral `src/relocation.ts` so both the decoder and
  relocation stage can share it without a cycle.

Every other type lives in the module that defines and owns it.

### Export style and convention

**Default: named exports inline at the declaration. `export default` is
allowed for single-value modules** (matching ya-risc-v), and preferred when a
module exists to expose one function, as in `link/relocate.ts`.

- Every named export is an `export` on its declaration: `export const`,
  `export async function*`, `export function*`, `export type`, `export class`.
- A single-value module may instead declare a local `const` and end with
  `export default name;`. Never write `export default function` — the
  declaration form is rejected because `func-style: expression` requires
  arrows (generators aside).
- **Public entry points keep named exports** so consumers can continue to write
  `import { assemble } from 'risc-v-asm'` and `import { link } from 'risc-v-asm'`.
- Post-declaration `export { ... }` / `export type { ... }` statements are
  reserved for package barrel re-exports in `index.ts` (e.g.
  `export { assemble } from '#assemble';`). A module that _defines_ `parse` uses
  `export const parse = ...`, not a trailing `export { parse };`.
- Barrel files (`index.ts`) re-export by name regardless of count. They may also
  define-and-export inline (e.g. `assemble/parse/index.ts` exports its own `parse`).
- **Do not export a type or function that is not used outside its module.**
  Tests do **not** count as external use, and a barrel re-export by itself does
  not count either.
- Generator declarations (`async function*` / `function*`) are the one place a
  declaration form is mandatory (JS has no arrow generator), so they are
  `export async function* name(...)` inline.
- Example: `src/index.ts` re-exports `assemble`, `link`, and `LinkOptions`;
  `src/assemble/index.ts` declares `export async function* assemble(...)` inline.

### Boundary philosophy

Parsing user-facing **strings** into typed **structures** is the CLI's job
(`bin.ts`). Library entry points take the structured form. In particular:

- `-march=ISA` is parsed and validated by `bin.ts` into a
  `ReadonlySet<string>`.
- `assemble()` accepts that set as `extensions`; it never re-parses an ISA
  string.
- `--defsym` remains `readonly string[]` because each entry is a simple
  `symbol=value` pair parsed once during layout.

### Package layout rationale (linker-ready)

The current layout is deliberate:

- `assemble/` contains the assembler code: parse, encode, layout orchestration,
  and instruction registry. `link/` is its sibling linker package.
- `elf.ts`, `relocation.ts`, and `utils/` stay at the root level because both
  the assembler and linker share them. `assemble/layout.ts` belongs to the
  assembler: the linker deliberately decodes ET_REL instead of consuming
  `LayoutSummary`.
- The root `index.ts` re-exports `assemble` from `#assemble` and `link` plus
  `LinkOptions` from `#link`, so the public API exposes both operations.

---

## 5. Public API and generator contracts

`src/index.ts` exposes two named functions, `assemble` and `link`, plus the
`LinkOptions` type.

The assembler is a direct async generator:

```ts
async function* assemble(
  input: string | readonly string[],
  options?: AssembleOptions
): AsyncGenerator<Uint8Array>;
```

- It is a **direct async generator**, not a promise for a generator. Consume it
  with `for await (const chunk of assemble(...))`.
- A **string is always source text** (even if it looks like a path).
- A **readonly string array is file paths**, assembled in order; labels may
  cross file boundaries. An empty array is empty source and never means stdin.
- The **library never reads stdin**.

`link` is also a direct async generator over object-file paths and/or in-memory
ET_REL bytes and emits an ELF64 ET_EXEC executable. It buffers the complete
executable and yields exactly one `Uint8Array`; unlike the assembler, its output
is not streamed incrementally:

```ts
async function* link(
  input: readonly (string | Uint8Array)[],
  options: LinkOptions = {}
): AsyncGenerator<Uint8Array>;

type LinkOptions = Readonly<{
  entry?: string;
  textStart?: bigint;
  dataStart?: bigint;
  defsym?: ReadonlyMap<string, bigint>;
  script?: string;
  allowUndefined?: boolean;
}>;
```

The array may mix object-file paths and complete in-memory `Uint8Array` objects.
In-memory objects receive `memory[index]` diagnostic labels based on their input
position. Inputs are validated when iteration starts; an empty array means no
input, and singleton non-array inputs are rejected. `LinkOptions` covers the entry
symbol, `.text`/`.data` base addresses, `--defsym` definitions, an optional
linker script, and `allowUndefined`. If the selected entry symbol is not found,
the executable entry address falls back to `textStart`.

In-memory input copies retained content section bytes, while path input uses
random-access positional file ranges rather than loading the file as one
buffer. The reader loads the ELF header, section-header table, string and
symbol tables, relocation tables, and content sections separately, retaining
only content section bytes plus parsed symbol and relocation metadata.

64-bit ELF values are represented as `bigint` throughout the linker: addresses,
symbol values and sizes, relocation offsets and addends, section sizes and
alignments, linker-script numbers, and 64-bit ELF header fields. `number` is
used only for 8/16/32-bit ELF fields, JavaScript buffer lengths, and buffer
indices. Convert bigint values to numbers only at explicit buffer boundaries
(`toBufferSize`) and never truncate a 64-bit ELF value silently.

```ts
type AssembleOptions = Readonly<{
  defsym?: readonly string[];
  marchAttr?: boolean;
  extensions?: ReadonlySet<string> | null;
}>;
```

- `defsym` — absolute `symbol=value` definitions, parsed once during layout.
- `marchAttr` — emit the optional `.riscv.attributes` section; defaults to `true`,
  and `false` disables attributes. The emitted architecture is fixed at
  `rv64i2p1_m2p0`, plus `c2p0` for compressed code, with 16-byte stack alignment;
  it is not derived from the `-march` restriction.
- `extensions` — allowed ISA extension atoms. `null`/absent means unrestricted;
  otherwise every instruction's `requires` must be a subset.

Two source passes run when iteration starts. Output is always an ELF64 ET_REL
object.

### Pass 1 — layout

```ts
type SymbolInfo = Readonly<{
  address: number | null; // null = referenced but not defined
  section: string | null; // null = absolute (--defsym) or undefined
  global: boolean;
}>;

type SectionInfo = Readonly<{
  name: string;
  size: number;
  alignment: number;
  relocations: readonly RelocationSpec[];
  flags: string | null;
  sectionType: string | null;
}>;

type LayoutSummary = Readonly<{
  symbols: ReadonlyMap<string, SymbolInfo>;
  hasCompressed: boolean;
  globalLabels: ReadonlySet<string>;
  sections: ReadonlyMap<string, SectionInfo>;
}>;

const summarizeLayout = async (
  statements: AsyncIterable<Statement>,
  defsym?: readonly string[]
): Promise<LayoutSummary>;
```

`parse` (in `assemble/parse/index.ts`) walks source once and emits fully **placed**
statements: it owns section cursors, alignment padding, and duplicate-label
checks. Every statement carries `labels`, `source`, `section`, `address`,
`size`, `relocations`, `alignment`, and `compressed` plus its kind-specific
payload.

`summarizeLayout` (in `assemble/layout.ts`) folds that stream into symbols and section
metadata without address arithmetic. It:

- Binds labels to the address of the statement they are attached to.
- Records referenced-only names as undefined globals.
- Accumulates per-section size, alignment, and relocations.
- Tracks compressed statements and computes section alignment. `.text` defaults
  to 4-byte alignment; other sections default to 8-byte alignment.
- Merges `--defsym` last. A defsym may fill a referenced-only name, but a
  defsym that collides with a **defined source label is an error**.

The summary is object-format agnostic: it carries only source-level facts
(`flags`/`sectionType` strings from `.section`, not ELF numeric codes).
`assemble/elf.ts` derives `sh_type`/`sh_flags` from those strings and section
names.

### Pass 2 — encoding (`#assemble/encode`)

```ts
export async function* encode(
  statements: AsyncIterable<Statement>,
  symbols: ReadonlyMap<string, number>,
  noBitsSections: ReadonlySet<string> = new Set(),
  executableSections: ReadonlySet<string> = new Set([TEXT_SECTION])
): AsyncGenerator<SectionChunk, void>;

type SectionChunk = Readonly<{ section: string; bytes: Uint8Array }>;
```

`encode` is a named export of the `#assemble/encode` package (import it as
`import { encode } from '#assemble/encode';`).

- Consumes a fresh `parse` stream; addresses, sizes, selected signatures,
  zero-substituted operands, and relocations all come from parsing.
- `resolveOperands` in `assemble/encode/operands.ts` only resolves encoder arguments.
- Every chunk is tagged with the section it belongs to, so the writer routes
  bytes by section regardless of stream order. This also means instructions that
  land in a non-`.text` section are emitted into that section, not `.text`.
- Statements in a NOBITS section (`noBitsSections`) are skipped so their bytes
  are never materialized.
- Alignment padding uses `nop`/`c.nop` in `executableSections` and zero bytes
  elsewhere. `assemble()` derives this set from each section's effective flags.
- Symbol operands reach the encoder as `0` placeholders; the corresponding
  `RelocationSpec` is emitted in the matching `.rela.<section>` section.

### ELF emission

```ts
type ContentSection = Readonly<{ name: string; offset: number; size: number; noBits: boolean }>;
type TrailerSection = Readonly<{ name: string; offset: number; data: Uint8Array }>;

type ElfParts = Readonly<{
  ehdr: Uint8Array;
  contentSections: readonly ContentSection[];   // file order, includes .text
  trailerSections: readonly TrailerSection[];    // .rela.*, .symtab, .strtab, .shstrtab, .riscv.attributes
  shdrTable: Uint8Array;
}>;

const computeElfParts = (summary: LayoutSummary, marchAttr?: boolean): ElfParts;

async function* writeElfStream(
  encodeChunks: AsyncIterable<SectionChunk>,
  parts: ElfParts
): AsyncGenerator<Uint8Array>;
```

`computeElfParts` pre-computes content and trailer sections and the
section-header table from pass-1 metadata. It assigns a file offset to **every**
content section in header order (`.text`, `.data`, `.rodata`, `.bss`, then any
arbitrary `.section` names); NOBITS sections occupy no file space and do not
advance the offset. A `.rela.<section>` is emitted for every content section
that carries relocations. `sh_type`/`sh_flags` come from the section's declared
`@type`/flag letters, falling back to name-based defaults.

`writeElfStream` yields, in order:

1. The 64-byte ELF header.
2. Streamed `.text` chunks as they arrive (`.text` is always the first content
   section, so this preserves O(1) text memory).
3. The remaining content sections in file order, buffered and placed at their
   offsets (NOBITS skipped).
4. Trailer sections in file order: `.rela.*`, `.symtab`, `.strtab`, `.shstrtab`,
   `.riscv.attributes` (when present).
5. The section-header table.

Memory footprint:

- `.text`: **O(1)** — streamed one chunk at a time.
- Non-`.text` content: **O(total size of those sections)** — buffered and placed
  by offset.
- Relocations: **O(number of symbol references)**, 24 bytes each.
- Symbols/strings: **O(symbol count)**.

### CLI input/output

- The assembler CLI calls public `assemble` from `#assemble`; it owns no
  symbol-table, encoding, ELF, or defsym logic.
- **stdin is supported**: with no file arguments, or with `-` among them, the
  CLI reads stdin as text and passes the string to `assemble`. The library
  itself never reads stdin.
- `-o -` writes the ELF object to stdout. File output is streamed to a sibling
  temporary path and renamed on success; a failed assembly removes the staging
  file without truncating an existing output.

---

## 6. Instruction metadata source of truth

`INSTRUCTION_MAP` (`ReadonlyMap<string, InstructionEntry>` exported from
`#assemble/instructions`) is the **sole authoritative registry** of mnemonic→encoding
metadata. It is one large `new Map([...])` expression.

### Entry shape

```ts
type InstructionEntry = {
  readonly encode: (...args: number[]) => Uint8Array;
  readonly instructionSize: number | ((rd: number, value: number | bigint) => number);
  readonly signatures: readonly InstructionSignature[];
  readonly requires: readonly string[];
};
```

- `encode` — variadic numeric arguments; `any` is banned.
- `instructionSize` — fixed number, or a function for variable-length
  pseudo-instructions (currently `li`).
- `requires` — extension atoms checked against `assemble`'s `extensions` set.
- `signatures` — variants selected by operand count and source shape.

### InstructionSignature

```ts
type InstructionSignature = {
  readonly sourceSignature: readonly ('register' | 'number' | 'address' | 'csr')[];
  readonly encoderSignature: readonly (
    | { readonly type: 'constant'; readonly value: number }
    | { readonly type: 'generatedLabel'; readonly sourceOperand: number }
    | { readonly type: 'register'; readonly sourceOperand: number }
    | { readonly type: 'csr'; readonly sourceOperand: number }
    | { readonly type: 'number'; readonly sourceOperand: number; readonly relocationType?: number }
    | {
        readonly type: 'wideNumber';
        readonly sourceOperand: number;
        readonly bits: readonly [number, number];
      }
    | {
        readonly type: 'numberPart';
        readonly sourceOperand: number;
        readonly bits: readonly [number, number];
        readonly signed: boolean;
        readonly nonzero?: boolean;
      }
    | {
        readonly type: 'address';
        readonly sourceOperand: number;
        readonly addressPart:
          | 'base'
          | 'offset'
          | 'offsetHigh'
          | 'offsetLow'
          | 'branchOffsetHigh'
          | 'branchOffsetLow'
          | 'jumpOffset'
          | 'cOffsetHiWord'
          | 'cOffsetLoWord'
          | 'cOffsetHiDouble'
          | 'cOffsetLoDouble'
          | 'cOffsetSpWord'
          | 'cOffsetSpDouble'
          | 'cOffsetSpWordHi'
          | 'cOffsetSpWordLo'
          | 'cOffsetSpDoubleHi'
          | 'cOffsetSpDoubleLo'
          | 'cStackAdjustHi'
          | 'cStackAdjustLo'
          | 'cBranchOffsetHigh'
          | 'cBranchOffsetLow';
        readonly relative: boolean;
        readonly relocationType?: number;
      }
  )[];
};
```

- `sourceSignature` describes what each source operand means; `encoderSignature`
  maps encoder arguments to operands or constants.
- `addressPart` distributes address/branch/jump bits to scattered immediate
  fields, including compressed-instruction stack, offset, and branch fields.
- `generatedLabel` creates the synthetic local label used by PC-relative
  pseudo-instruction expansions. `relocationType` overrides the inferred
  relocation on `number` and `address` arguments.
- `'csr'` resolves a CSR name via `CSR_NAMES` or a numeric address (0–4095).
  CSR names are accepted **only** in the CSR slot of `csrr*`; the same text
  elsewhere is an ordinary symbol. `csrrw`/`csrrs`/`csrrc` source order is
  `(rd, csr, rs1)`; the encoder API order is `(rd, rs1, csr)`.
- No privilege or accessibility checking is performed.
- `numberPart` declares one field of an immediate split across several encoder
  arguments. `signed` is required (c.li's imm[5:0] is signed, c.slli's shamt is
  unsigned); all fields sharing one source operand must agree. `nonzero` marks
  a reserved zero encoding (c.lui, c.addi4spn).
- `wideNumber` declares one field of a 64-bit immediate that must not pass
  through a JavaScript `number`. It resolves the operand as a `bigint` and emits
  bits `[low, high]` of it. `li` is the only user: it encodes the immediate as
  two 32-bit halves, so sizing (`instructionSize`) and encoding agree at every
  64-bit value. `li` accepts the signed-through-unsigned 64-bit range
  (`-2^63`..`2^64-1`); anything wider is rejected while placing the statement.

### Byte-quantity naming

`size` is the word for a region of bytes (statement, section, element, buffer,
encoded instruction). **`length` is reserved for element counts** — JavaScript
`String`/`Array` `.length` — and is never used for bytes.

### Stay table-driven

- **No mnemonic-specific encode helpers.** Use
  `INSTRUCTION_MAP.get(mnemonic)!` plus `resolveOperands()`; never branch on
  which mnemonic is being assembled.
- **No second mnemonic registry.**
- **No switches, Sets of mnemonics, or handler closures** for operand
  resolution.
- **Never remove an instruction** (mnemonic, encoder, or registry entry) unless
  explicitly requested.

### `-march` enforcement

- `-march=VALUE` string parsing and validation live in `src/assemble/bin.ts`:
  - `parseMarch` expands gas implications (`g` → `i,m,a,f,d,zicsr,zifencei`;
    `d` → `f`; the `rv64`/`rv32` prefix always implies `i`), strips version
    digits, and accepts compact and underscore forms.
  - `assertValidMarch` rejects extension atoms that appear in no entry's
    `requires` (excluding internal system atoms).
- The resulting `ReadonlySet<string>` is passed to `assemble` as `extensions`;
  `null` means unrestricted.
- `assemble` forwards the set to `parse`; `parseInstruction` checks each
  mnemonic's `requires` during pass 1, before any output, and throws naming the
  mnemonic and the first missing extension.
- The library default is unrestricted — every registered mnemonic assembles.

### Linting configuration

`oxlint.config.ts` discovers package roots from `src/**/index.ts` and generates
private-sibling import restrictions dynamically.

- Built-in Oxlint rules only; JS plugins are not used (Oxlint 1.94.0 crashes on
  Linux arm64 with JS plugins).
- `sonarjs/cognitive-complexity` is replaced by `complexity` (cyclomatic, cap
  15).
- Not enforced (JS-plugin predicates): `sonarjs/no-duplicate-string`,
  `sonarjs/no-identical-functions`, `security/detect-non-literal-regexp`.
  `import/no-unresolved` is covered by `tsc`.
- Function declarations are rejected by `func-style: expression` (generators are
  the sole exception). Default exports are permitted; there is no
  `import/no-default-export` rule.
- Formatting is Prettier's job, separately.

---

## 7. Parsing, directives, and errors

### Parser

`parse` (`assemble/parse/index.ts`) is a streaming async generator:

```ts
const parse = async function* (
  lines: AsyncIterable<SourceLine>,
  startAddress = 0,
  extensions: ReadonlySet<string> | null = null
): AsyncGenerator<Statement>;
```

It handles comments, labels, `;` separators, backslash continuations, operand
splitting, section cursors, and alignment padding. It yields a final zero-size
statement when labels are pending at EOF.

`parseInstruction` (`assemble/parse/instructions.ts`):

```ts
const parseInstruction = (
  token: string,
  texts: readonly string[],
  source: SourceLocation,
  extensions: ReadonlySet<string> | null = null
): Omit<InstructionStatement, 'modifiedOperands' | 'references' | 'signature'>;
```

- Lowercases and validates the mnemonic, then gates on `extensions` **before**
  operand parsing.
- Classifies operands as registers, integer literals, or structured addresses.
- Selects a registry signature by operand count and source shape.
- Parses `%hi`/`%lo`/`%pcrel_hi`/`%pcrel_lo` operators.

`assemble/parse/placement.ts` selects the signature and computes instruction size,
references, relocations, and zero-substituted operands. Placement needs only the
statement and cursor, never a symbol value.

### Directives

Section switches: `.text` (initial), `.data`, `.rodata`, `.bss`, and
`.section <name>[, "flags"[, @type]]`.

- **`.section` accepts arbitrary names and its flags/type drive ELF metadata.**
  The optional `"flags"` string and `@type` are parsed in `directives.ts`, carried
  on `SectionInfo` (`flags`, `sectionType`), and applied by `assemble/elf.ts`:
  - `@nobits` (or any `.bss` section) → `SHT_NOBITS` with no file bytes; other
    types (default `@progbits`) → `SHT_PROGBITS`.
  - Flag letters map to `sh_flags`: `a` → `SHF_ALLOC`, `w` → `SHF_WRITE`,
    `x` → `SHF_EXECINSTR`. When a section declares no flags, name-based defaults
    apply: `.text` → `ax`, `.data`/`.bss` → `aw`, anything else → `a`.
  - Re-declaring a section updates only the attributes supplied; two conflicting
    non-null flags or types for the same section is an error.
  - A `.rela.<section>` is emitted for every content section that carries
    relocations (e.g. `.rela.mydata`), with `sh_info` pointing at that section.
- `.text`, `.data`, `.rodata`, and `.bss` are always emitted, empty when the
  source never entered them; a custom `.section` name is emitted only when the
  source enters it. Every non-`.text` section defaults to 8-byte alignment. Any
  section may hold instructions or data; bytes are routed by the statement's
  section, so an instruction in `.data` lands in `.data`.

Data directives:

- `.byte`, `.half`/`.short`/`.2byte`, `.word`/`.long`/`.4byte`,
  `.dword`/`.quad`/`.8byte`.
- `.string`/`.asciz` (quoted, NUL-terminated).
- `.zero`/`.space` (optional `fill` parsed but not applied).
- `.align`/`.p2align` (power-of-two exponent; `.align 0` is a no-op),
  `.balign` (byte boundary). `maxSkip` is honored. Padding is `nop` (and at most
  one `c.nop`) in any **executable** section (`.text` or a custom section
  declared with the `x` flag) and zeros elsewhere; the `fill` operand is parsed
  but not applied. Executability is decided by `sectionIsExecutable(name,
flags)` from the effective flag letters.
- Symbol operands produce `R_RISCV_64` for 8-byte elements and `R_RISCV_32`
  otherwise.
- Numeric range: signed minimum through unsigned maximum of the element width.

Visibility: `.globl`/`.global`.

`.bss` permits only `.zero`/`.space`, alignment directives, `.globl`/`.global`,
and section switches.

Symbol assignment (`name = expr`) is rejected. Unknown directives and
directives such as `.file`, `.type`, `.size`, `.fill`, and `.include` are
rejected with a line number.

### Labels and symbols

- Definition: a unique digit-only label or
  `[A-Za-z_.$][A-Za-z0-9_.$]*`, followed by `:`.
- Reference: identifier, a `\d+[bf]`-shaped symbol name, or `.` (current
  location). Numeric `b`/`f` references are ordinary symbols: they do not
  resolve directionally to the nearest numeric label.
- Labels are case-sensitive; duplicate definitions, including repeated
  digit-only labels, are errors.
- Data operands accept `symbol` and `symbol±constant`; `symbol±constant` is
  also accepted in address operands.

### Integer literals

`parseIntegerLiteral` (`utils/integer.ts`):

- Optional leading `+`/`-`.
- Decimal, `0x`, `0b`, `0o`.
- Underscore separators allowed.
- Returns `bigint` or `null`.

### Relocations

`src/relocation.ts` is the neutral leaf module:

| Constant               | Value |
| ---------------------- | ----- |
| `R_RISCV_32`           | 1     |
| `R_RISCV_64`           | 2     |
| `R_RISCV_PCREL_HI20`   | 23    |
| `R_RISCV_PCREL_LO12_I` | 24    |
| `R_RISCV_PCREL_LO12_S` | 25    |
| `R_RISCV_HI20`         | 26    |
| `R_RISCV_LO12_I`       | 27    |
| `R_RISCV_LO12_S`       | 28    |

`R_RISCV_BRANCH` (16) and `R_RISCV_JAL` (17) are module-private numeric
constants used through `ADDRESS_PART_RELOCATION`, not exports. The module also
exports `ADDRESS_PART_RELOCATION`, `RelocationSpec`, and `InputRelocation`.

Operator-to-relocation selection lives in `parse/placement.ts`, where the
instruction's immediate format is known:

- `%hi` → `R_RISCV_HI20` (U-type fields only).
- `%lo` → `R_RISCV_LO12_I` in an I-type field, `R_RISCV_LO12_S` in an S-type
  field.
- `%pcrel_hi` → `R_RISCV_PCREL_HI20` (U-type fields only).
- `%pcrel_lo` → `R_RISCV_PCREL_LO12_I` in an I-type field,
  `R_RISCV_PCREL_LO12_S` in an S-type field.
- An operator written in a field that cannot carry it (for example `%hi` in an
  I-type instruction, `%lo` in a branch/jump, or any operator on a compressed
  instruction) is an error.
- Validation is format-based, not mnemonic-paired: gas accepts `%hi` and
  `%pcrel_hi` on either U-type instruction (`lui`, `auipc`), so this assembler
  does too. LLVM MC is deliberately stricter here; do not follow it.
- An operator over an integer literal (`%lo(4)`, `%hi(0x1234)`) is folded by
  `resolveNumber` and emits no relocation, but it is still format-checked, so
  `jal x1, %lo(1)` is rejected. `%pcrel_hi`/`%pcrel_lo` over a constant is an
  error rather than a fold: a PC-relative offset has no constant value.
- Operator classification is lexical: an integer literal inside an operator is
  a constant even when a digit-only label of that name exists, because the
  decision is made while placing the statement, without a symbol table.
- Data directives reject relocation operators outright (`unsupported data
operand`), so the instruction path is the only place operators are parsed.
- Symbolic branches/jumps → `R_RISCV_BRANCH` / `R_RISCV_JAL`.
- `lui`/`auipc` default to `R_RISCV_HI20`; other numeric operands default to
  `R_RISCV_LO12_I`.
- Relocations are collected per content section and emitted as RELA in a
  matching `.rela.<section>` for every section that needs one. `.bss` has none.

### Errors

Errors are `Error` instances raised while the generator is consumed. Source
errors include `name:line:` (1-based, reported verbatim). Validation covers
unknown mnemonics, malformed/duplicate labels, unsupported directives, invalid
`li` immediates, numeric range errors, address overflow, operator/format
mismatches, and malformed `--defsym` values or collisions with source labels.

---

## 8. CLI behavior and scope

`bin.ts` provides `as` and `ld` subcommands.

### `as`

The assembler interface is GNU-as-like.

- `-o, --output <objfile>` — default `a.out`; `-o -` writes stdout.
- `--march <ISA>` — set architecture; parsed into an extension set (default:
  unrestricted).
- `--defsym <symbol=value>` — repeatable nonnegative absolute symbol.
- `--mno-relax` — **required**; relaxation is unimplemented.
- `--march-attr` — emit `.riscv.attributes` (accepted no-op default).
- `--mno-arch-attr` — do not emit `.riscv.attributes`.
- `--mno-csr-check` — accepted no-op default.
- `--mlittle-endian`, `--fno-pic` — accepted no-op defaults.
- `--target-help` — print RISC-V target options and exit 0.
- `--version` / `-version` — print version and exit 0.
- `--help` — print help and exit 0.

Input: files are assembled in order. With no files, or if any file is `-`,
stdin is read as text.

GNU one-dash normalization covers `-oFILE`, `-march=VALUE`, `-mno-relax`,
`-fno-pic`, `-version`, and the `-m…` boolean defaults.

Exit status is `0` on success (including help/version/target-help) and `1` on
invalid options, assembly errors, or unsupported features. A closed stdout —
for example `risc-v-asm as -o - file | head` — is treated as a clean early exit:
`src/bin.ts` installs a stdout `error` listener that exits `0` on `EPIPE`.

Unregistered options (e.g. `-I`, `-g`, `--fpic`) are rejected by Commander as
unknown options. `assertValidCliOptions` enforces `-mno-relax`.

### `ld`

The linker accepts one or more ELF64 ET_REL object paths and writes a static
ELF64 ET_EXEC executable. It does not read stdin.

- `-o, --output <file>` — default `a.out`; `-o -` writes stdout.
- `-e, --entry <symbol>` — default `_start`; a script `ENTRY` supplies the
  default when the option is absent.
- `-Ttext <address>` — conventional `.text` base, default `0x10000`.
- `-Tdata <address>` — optional conventional `.data` base.
- `-T, --script <file>` — read linker-script text from a file.
- `--defsym <symbol=value>` — repeatable unsigned 64-bit absolute definition.
- `--allow-undefined` — permit unresolved symbols; `--no-undefined` is the
  accepted default.
- `--target-help`, `--version`, and `--help` — print information and exit 0.

CLI addresses and defsym values are parsed to `bigint` at the boundary. Root
argument normalization accepts GNU one-dash forms including `-Ttext` and
`-Tdata`; `-T` takes the script path as a separate argument.

The linker-script parser supports `ENTRY`, `MEMORY`, `SECTIONS`, `NOLOAD`,
explicit addresses, `>REGION`, `* (pattern)` selectors, `*`/`?` wildcards, and
decimal/hexadecimal numbers with binary K/M/G suffixes. File-specific selectors,
`KEEP`, `SORT`, `ALIGN`, `PROVIDE`, location-counter arithmetic, and general
expressions are outside the supported subset. Unmatched sections are appended
as orphans using conventional placement.

---

## 9. Coding conventions

### TypeScript

- `strict` with `noUncheckedIndexedAccess`, `noUnusedLocals`,
  `noUnusedParameters`, `verbatimModuleSyntax`.
- **`type` aliases preferred** over `interface`.
- **`any` is banned globally.**
- **Prefer required metadata fields.** Optional instruction metadata is limited
  to `numberPart.nonzero` and `relocationType` overrides on `number`/`address`.
- Prefer `ReadonlyMap`/`ReadonlySet` and `Readonly<{...}>` over mutable or
  `Readonly<Record<...>>` lookup tables.

### Functions

- **Arrow functions** everywhere: `const f = (...): T => { ... }`.
- **No `FunctionExpression`** (`function () {}`); use arrows.
- **`export default` is allowed** for single-value modules, but must be written
  as `const name = ...` followed by `export default name;`, never as
  `export default function`.
- **Exception**: generators must be declarations (`async function*` /
  `function*`) because JavaScript has no arrow-generator syntax. Add
  `/* oxlint-disable func-style */` at the file top with a comment.
- Prettier is authoritative.

### Naming

- `size` = bytes of a region. `length` = element count only.
- `assert*` — validate and throw (returns `void`).
- `parse*` — extract fields from text.
- `resolve*` — look up or derive a value.
- **One spelling per concept.** No aliases or vague `validate*`/`process*`.
- Structural narrowing (presence of a unique payload key) is preferred over
  discriminant tags for `DirectiveStatement`.

### Imports

- Always `#` package imports, never relative paths.
- No `.js` extensions.
- Tests may deep-import private siblings but must use `#` syntax.
- `#testing/stream` is available to all tests.

### Documentation

- JSDoc header on every production helper, including local named functions.
  Exception: the large encoder families in `assemble/instructions/canonical.ts`,
  `assemble/instructions/pseudo.ts`, and `assemble/instructions/formats.ts`.
- Brief comments for nontrivial regexes.
- No comments that restate the obvious.
- Keep this file, `README.md`, and `CONTRIBUTING.md` in sync with behavior
  changes.

### Design preferences (binding, not all lint-enforced)

- Small cohesive modules; one responsibility per file.
- Leaf modules import nothing.
- Keep the public surface minimal; do not export test-only or internal symbols.
- Parse user-facing strings at the CLI boundary; library APIs take typed
  structures.
- Design CLI flags for gas compatibility. Match gas's per-feature defaults where
  they exist: `--march-attr` emits `.riscv.attributes` by default. When a feature
  has a binary pair, follow whichever side gas enables.
- Do not register an unsupported non-default option merely to reject it. Leave
  such options unregistered and undocumented so Commander reports them as
  unknown; matching the GNU default already provides the supported behavior.
- Required overrides remain appropriate when omission would silently select an
  unsupported GNU default, as with `--mno-relax`. Accepted no-op flags may select
  an already-supported GNU default, but never silently accept a flag that would
  request unimplemented behavior.
- Public library defaults for behavior shared with the CLI must match the CLI
  and GNU defaults; for example, `assemble()` emits `.riscv.attributes` unless
  `marchAttr` is `false`.
- Do not add dependencies without need.

### Dependencies

Runtime dependencies are `commander` for the CLI and the Lezer packages for
linker-script parsing. Dev tooling: Oxlint, Prettier, tsx, esbuild, rimraf,
TypeScript, `@types/node`, rolldown and its dts plugin.

---

## 10. Testing guidance

- **`node:test`** with **`node:assert/strict`**.
- Tests are **colocated**: `src/**/*.test.ts`.
- Runner: `tsx --conditions @risc-v-asm/source --test "src/**/*.test.ts"`.
- Shared helpers:
  - `testing/stream.ts` (`#testing/stream`): `asyncItems`, `collectBytes`.
  - `testing/elf.ts` (`#testing/elf`): `hexBytes` plus golden ET_REL objects and
    golden ET_EXEC executables with the source text that produces them, used by
    the assembler, linker, and CLI integration tests.
- **Encoder tests assert exact bytes.** Compare against
  `INSTRUCTION_MAP.get(mnemonic)!.encode(...)` or a `Uint8Array.from([...])`
  literal. Do not weaken byte tests to length-only checks.
- Length checks are acceptable for composite assembly scenarios whose exact
  bytes are covered by an encoder-level test.
- CLI tests spawn
  `node --import tsx --conditions @risc-v-asm/source src/bin.ts ...` via
  `runCli` in `src/bin.test.ts`; `runCli` injects `--mno-relax` and returns
  `{ exitCode, stdout, stderr, stdoutBytes }`. Spawn `process.execPath`, not
  `npx`: on Windows `npx` is `npx.cmd`, which `spawn` cannot resolve without a
  shell.
- Use `mkdtemp(join(tmpdir(), ...))` for file-creating tests.
- **Add a regression test for every bug fixed.**
- Do not add tests for trivial lookup tables; cover them through behavior.

---

## 11. Build and packaging

```
npm run build
  → rimraf dist
  → rolldown -c rolldown.config.mjs   # bundled dist/index.d.ts + map
  → esbuild src/index.ts src/bin.ts --splitting --sourcemap=external
```

- `npm pack` and `npm publish` run `prepack`, which runs `npm run build` so
  generated output cannot be stale.
- Declaration bundling uses `rolldown-plugin-dts` (Oxc generator), not the
  TypeScript compiler API.
- The build emits `dist/index.d.ts` and its map, plus the shared bundle chunks
  and the CLI.
- Test files never enter `dist/`; declaration input starts at `src/index.ts`.

### Package exports

```json
{
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "default": "./dist/index.js"
    }
  },
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "bin": { "risc-v-asm": "./dist/bin.js" },
  "files": ["dist", "README.md", "LICENSE"]
}
```

- Published contents: `dist/`, `README.md`, `LICENSE`.
- **`dist/` is generated; never hand-edit it.**

### Import map (development/testing)

```json
{
  "imports": {
    "#index": {
      "@risc-v-asm/source": "./src/index.ts",
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    },
    "#assemble": { "@risc-v-asm/source": "./src/assemble/index.ts" },
    "#assemble/bin": { "@risc-v-asm/source": "./src/assemble/bin.ts" },
    "#assemble/encode": { "@risc-v-asm/source": "./src/assemble/encode/index.ts" },
    "#assemble/instructions": {
      "@risc-v-asm/source": "./src/assemble/instructions/index.ts"
    },
    "#assemble/parse": { "@risc-v-asm/source": "./src/assemble/parse/index.ts" },
    "#assemble/elf": { "@risc-v-asm/source": "./src/assemble/elf.ts" },
    "#assemble/layout": { "@risc-v-asm/source": "./src/assemble/layout.ts" },
    "#assemble/source": { "@risc-v-asm/source": "./src/assemble/source.ts" },
    "#package.json": {
      "@risc-v-asm/source": "./package.json",
      "default": "./package.json"
    },
    "#relocation": { "@risc-v-asm/source": "./src/relocation.ts" },
    "#elf": { "@risc-v-asm/source": "./src/elf.ts" },
    "#link": { "@risc-v-asm/source": "./src/link/index.ts" },
    "#link/bin": { "@risc-v-asm/source": "./src/link/bin.ts" },
    "#link/source": { "@risc-v-asm/source": "./src/link/source.ts" },
    "#link/elf": { "@risc-v-asm/source": "./src/link/elf/index.ts" },
    "#link/resolve-symbols": {
      "@risc-v-asm/source": "./src/link/resolve-symbols.ts"
    },
    "#link/placement": { "@risc-v-asm/source": "./src/link/placement.ts" },
    "#link/script": { "@risc-v-asm/source": "./src/link/script/index.ts" },
    "#link/relocate": { "@risc-v-asm/source": "./src/link/relocate.ts" },
    "#utils/*": { "@risc-v-asm/source": "./src/utils/*.ts" }
  }
}
```

The `@risc-v-asm/source` condition resolves `#` imports to TypeScript source
during development and testing. Published consumers use only the package-root
`exports` map.

### Releasing

`.github/workflows/release.yml` publishes on a published GitHub release, and the
tag must match `package.json`'s version. The publish job uses **npm trusted
publishing**: it holds `id-token: write`, passes no `NODE_AUTH_TOKEN`, and lets
the npm CLI exchange the GitHub OIDC token for a short-lived publish token.
Provenance is generated automatically.

- Keep the `npm publish` step in `release.yml`. Validation matches the calling
  workflow's filename, so moving it into a reusable workflow breaks the trusted
  publisher configuration.
- Trusted publishing requires npm CLI 11.5.1 or newer and a GitHub-hosted
  runner; it cannot be configured until the package exists on npm.

**One-time setup**, needed only because the package does not exist on npm yet.
None of this is repeated per release.

1. Publish the first version by hand, not through the release workflow: set the
   version, commit, tag it `v<version>`, push the tag, then `npm login` and run
   `npm publish --otp=<code>` from a clean checkout. Do not create a GitHub
   release for this version — its workflow would try to publish a version that
   already exists. Never use `npm publish --bypass-2fa`, which defeats the
   account's second factor.
2. On npmjs.com → package → Settings → Trusted Publisher, add GitHub Actions
   with owner `raymond-lam`, repository `risc-v-asm-node`, and workflow filename
   `release.yml`. The configuration expires if it does not complete a publish
   within two days.
3. On npmjs.com → package → Settings → Publishing access, choose "Require
   two-factor authentication and disallow tokens". The setting is stored with
   the package and applies to every future publish; it makes OIDC the only way
   in. This repository stores no npm token and the workflow references none, so
   there is nothing to delete — the setting keeps it that way.

**Every release after that:** bump `package.json`, commit, and create a GitHub
release tagged `v<version>`. The workflow checks that the tag matches, runs CI,
and publishes with OIDC. Nothing on npmjs.com needs to change again.

---

## 12. Git and workflow safety

- The worktree may contain intentional uncommitted changes. Do not assume it is
  clean.
- **Do not `commit`, `push`, `amend`, `reset`, or discard changes** unless
  explicitly asked.
- **Do not stage files** as part of a task unless instructed.
- Inspect `git status` / `git diff` before and after editing.
- Do not add generated artifacts, logs, or `a.out` to the repository.
- Run `npm run format:check` (or `fix`) before final output.
- Run `npm run check` as the definitive gate; run `npm run build` when public
  types or entry points change.
