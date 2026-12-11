# risc-v-asm — RISC-V RV64 assembler and static linker for Node.js

[![npm version](https://img.shields.io/npm/v/risc-v-asm.svg)](https://www.npmjs.com/package/risc-v-asm)
[![Node.js >=24.2](https://img.shields.io/badge/node.js-%3E%3D24.2-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](./LICENSE)
[![Coverage Status](https://coveralls.io/repos/github/raymond-lam/risc-v-asm-node/badge.svg?branch=main)](https://coveralls.io/github/raymond-lam/risc-v-asm-node?branch=main)

`risc-v-asm` is a RISC-V RV64 assembler and static linker for Node.js, written in
TypeScript and available to JavaScript and TypeScript as an ESM-only library. It
provides GNU as/ld-style CLIs and streaming APIs, with no required system RISC-V
toolchain. The assembler resolves labels, expands pseudo-instructions, emits
per-section relocations, and writes **ELF64 ET_REL** object files. The linker
combines those objects, resolves symbols, applies relocations, and writes static
**ELF64 ET_EXEC** executables.

## Features

- **975 instruction mnemonics** across RV64I and the M, A, F, D, Q, C, H, V,
  `Z*`, and `S*` extension families, including compressed, bit-manipulation,
  crypto, and vector instructions.
- **ELF64 objects and static executables**, including per-section relocations,
  local/global symbols, full-width `bigint` addresses, ET_REL object output, and
  ET_EXEC static linking.
- **Streaming JavaScript and TypeScript APIs** for assembling source and linking
  object files or in-memory objects.
- **Multi-section assembly** with standard and custom sections, data directives,
  alignment, labels, and relocation operators.
- **Pseudo-instructions** with deterministic expansion and compressed-instruction
  support.
- **GNU ld-style linker scripts** for a documented subset of `ENTRY`, `MEMORY`,
  `SECTIONS`, wildcards, regions, and `NOLOAD`; full GNU compatibility is not
  claimed.

The tools intentionally omit linker relaxation, dynamic linking, shared-library
output, debug information, general expression evaluation, and CSR
privilege/accessibility checking.

---

## Install

```sh
npm install risc-v-asm
```

**Requirements**

- **Node.js 24.2 or newer** (ESM-only package).
- TypeScript consumers should set `moduleResolution` to `"bundler"`, `"node16"`,
  or `"nodenext"`.

The CLI is available as `risc-v-asm` (via `npx`, a local `node_modules/.bin`, or
a global install).

## CLI Quick start

Create `program.s`:

```asm
.section .text
.globl _start
_start:
  li a0, 42
  ret
```

Assemble it into an ELF64 ET_REL object, then link a static ELF64 ET_EXEC
executable. The assembler requires `--mno-relax` because linker relaxation is not
implemented.

```sh
npx risc-v-asm as --mno-relax -o program.o program.s
npx risc-v-asm ld -o program program.o
```

---

## Assembler CLI

### Synopsis

```sh
risc-v-asm as [options] [file...]
```

Input files are assembled in order and labels may refer across file boundaries.
With **no file arguments**, or when **`-`** is one of the file arguments, source
is read from **stdin**. Output is always an ELF64 ET_REL object; `-o -` writes
it to stdout.

### Options

| Option                    | Description                                       | Default      |
| ------------------------- | ------------------------------------------------- | ------------ |
| `-o, --output <objfile>`  | Output file; `-o -` writes stdout                 | `a.out`      |
| `--march <ISA>`           | Restrict to an ISA (see below)                    | unrestricted |
| `--march-attr`            | Emit the `.riscv.attributes` section (no-op)      | on           |
| `--mno-arch-attr`         | Do not emit arch attributes                       | off          |
| `--defsym <symbol=value>` | Define a nonnegative absolute symbol (repeatable) | —            |
| `--mno-relax`             | Disable linker relaxation (**required**)          | required     |
| `--mlittle-endian`        | Little-endian output (no-op default)              | on           |
| `--fno-pic`               | Non-position-independent code (no-op default)     | on           |
| `--mno-csr-check`         | Disable CSR checking (no-op default)              | on           |
| `--target-help`           | Print RISC-V target options and exit              | —            |
| `--version` / `-version`  | Print version and exit                            | —            |
| `--help`                  | Print help and exit                               | —            |

GNU one-dash spellings are normalized: `-oFILE`, `-march=VALUE`, `-mno-relax`,
`-fno-pic`, `-version`, and the `-m…` boolean forms.

### Architecture restriction (`-march`)

By default every registered mnemonic assembles. With `-march=ISA`, only
instructions whose required extensions are all present in the ISA set are
accepted; violations report the mnemonic and the first missing extension.

- Compact form: `-march=rv64imc`, `-march=rv64gc`.
- Underscore form: `-march=rv64i_zicsr_zifencei`, `-march=rv64im_zba_zbb`.
- Version digits are accepted and ignored: `-march=rv64i2p1_m2p0`.
- `rv32` and `rv64` prefixes are accepted and always imply `i`.
- Gas implications are applied: `g` → `i,m,a,f,d,zicsr,zifencei`, and `d` → `f`.
- Unsupported extension names are rejected before any input is read.

### Attributes (`-march-attr`)

Like gas, the assembler emits a `.riscv.attributes` section **by default**. It
describes the architecture (`rv64i2p1_m2p0`, plus `c2p0` when any compressed
instruction is present) and the stack alignment. `--march-attr` is accepted as a
redundant no-op; use `--mno-arch-attr` to omit the section.

### Unsupported options

- Unregistered options such as `-I`, `-g`, or `--fpic` are rejected as unknown
  options.

### Exit status

- **0** — success, including `--help`, `--version`, `--target-help`, and a
  stdout reader that closes early (such as `… | head`).
- **1** — invalid options, assembly errors, or unsupported features.

### Examples

```sh
# Assemble to a.out (ELF64 ET_REL)
risc-v-asm as -mno-relax program.s

# Choose the output file
risc-v-asm as -mno-relax -o program.o program.s

# Write the object to stdout
risc-v-asm as -mno-relax -o - program.s

# Read source from stdin
cat program.s | risc-v-asm as -mno-relax -o program.o

# Restrict to an ISA and define an absolute symbol
risc-v-asm as -mno-relax -march=rv64im --defsym=base=0x200 -o program.o program.s
```

---

## Linker CLI

### Synopsis

```sh
risc-v-asm ld [options] file...
```

The linker accepts ELF64 ET_REL object files and writes a static ELF64 ET_EXEC
executable. At least one input file is required; the linker CLI does not read
objects from stdin. `-o -` writes the executable to stdout.

### Options

| Option                    | Description                                     | Default    |
| ------------------------- | ----------------------------------------------- | ---------- |
| `-o, --output <file>`     | Output file; `-o -` writes stdout               | `a.out`    |
| `-e, --entry <symbol>`    | Entry-point symbol                              | `_start`   |
| `-Ttext <address>`        | Base address for conventional `.text` placement | `0x10000`  |
| `-Tdata <address>`        | Base address for conventional `.data` placement | sequential |
| `-T, --script <file>`     | Read placement rules from a linker script       | —          |
| `--defsym <symbol=value>` | Define an absolute symbol (repeatable)          | —          |
| `--allow-undefined`       | Permit unresolved symbols                       | off        |
| `--no-undefined`          | Reject unresolved symbols (no-op default)       | on         |
| `--target-help`           | Print RISC-V linker options and exit            | —          |
| `--version`               | Print version and exit                          | —          |
| `--help`                  | Print help and exit                             | —          |

Addresses and `defsym` values are nonnegative unsigned 64-bit integers. Decimal
and JavaScript `BigInt`-compatible base prefixes such as `0x` are accepted.

### Linker scripts

The supported GNU-ld-compatible subset includes:

- `ENTRY(symbol)` to set the default entry symbol.
- `MEMORY` regions with permission letters, `ORIGIN`, and `LENGTH`.
- `SECTIONS` output definitions with `* (pattern)` input-section selectors.
- Exact, `*`, and `?` section-name patterns.
- Explicit output addresses, `(NOLOAD)`, and `>REGION` assignments.
- Decimal or hexadecimal numbers with optional binary `K`, `M`, or `G` suffixes.
- `//` and `/* ... */` comments.

For example:

```ld
ENTRY(_start)

MEMORY {
  ROM (rx) : ORIGIN = 0x10000, LENGTH = 64K
  RAM (rw) : ORIGIN = 0x20000, LENGTH = 64K
}

SECTIONS {
  .text : { *(.text) *(.text.*) } >ROM
  .rodata : { *(.rodata) *(.rodata.*) } >ROM
  .data : { *(.data) } >RAM
  .bss (NOLOAD) : { *(.bss) } >RAM
}
```

This is deliberately not a complete GNU linker-script implementation. It does
not support file-specific selectors such as `foo.o(.text)`, `KEEP`, `SORT`,
`ALIGN`, `PROVIDE`, location-counter arithmetic, or general expressions.
Unmatched input sections are appended as orphans using conventional placement.

### Examples

```sh
# Assemble and link a static executable
risc-v-asm as -mno-relax -o program.o program.s
risc-v-asm ld -o program program.o

# Select addresses and allow unresolved symbols
risc-v-asm ld -Ttext 0x10000 -Tdata 0x20000 --allow-undefined -o program program.o

# Use a linker script
risc-v-asm ld -T program.ld -o program program.o
```

---

## Source syntax

### Comments

`#` and `//` both start a comment that runs to end of line. Statements may be
separated with `;`, and a trailing `\` continues a statement on the next line.

### Labels

A label is a name followed by `:`. Names match `[A-Za-z_.$][A-Za-z0-9_.$]*`;
digits-only names are also accepted. Labels are case-sensitive, may share a
line, and resolve to the address of the statement they precede. Duplicate
labels are errors.

```asm
start:
    addi x1, x0, 1
loop: slli x1, x1, 2
```

Numeric labels and `1b`/`2f`-style references are parsed as ordinary symbol
names; this assembler does **not** implement gas-style directional local-label
resolution. Unresolved references become relocations.

### Directives

#### Sections

- `.text` — executable code (the initial section).
- `.data` — writable data.
- `.rodata` — read-only data.
- `.bss` — zero-initialized writable data (`SHT_NOBITS`; occupies no file
  space).
- `.section <name>[, "flags"[, @type]]` — switch to **any** named section.
  Optional flags and type drive ELF metadata: `a`/`w`/`x` map to
  `SHF_ALLOC`/`SHF_WRITE`/`SHF_EXECINSTR`, and `@nobits` produces `SHT_NOBITS`.
  Unspecified attributes fall back to the name (`.bss` → NOBITS, `.text` → AX,
  `.data`/`.bss` → WA, anything else → A). Re-declarations may add attributes
  but conflicting non-empty flags or types are errors.

`.text`, `.data`, `.rodata`, and `.bss` are always emitted, empty when unused.
Custom sections are emitted only when the source enters them. `.text` defaults
to 4-byte alignment and other sections default to 8-byte alignment.

#### Symbol visibility

`.globl <name>` / `.global <name>` marks a label `STB_GLOBAL`. It may appear
before or after the definition.

#### Data

- `.byte`, `.half`/`.short`/`.2byte`, `.word`/`.long`/`.4byte`,
  `.dword`/`.quad`/`.8byte` — fixed-width little-endian elements. Numeric
  values range from the signed minimum to the unsigned maximum of the width.
  A symbol element produces `R_RISCV_64` for `.dword`/`.quad`/`.8byte` and
  `R_RISCV_32` for every other width.
- `.string "<text>"` / `.asciz "<text>"` — UTF-8 bytes plus a NUL terminator.
- `.zero <n>` / `.space <n>` — `<n>` zero bytes.
- `.align <e>` / `.p2align <e>` — pad to a `2^<e>`-byte boundary; `.align 0`
  is a no-op.
- `.balign <n>` — pad to an `<n>`-byte boundary.

Alignment directives accept an optional fill value and maximum skip. The
maximum skip is honored; the fill value is parsed but not applied. Padding is
`nop` (plus at most one `c.nop`) in executable sections — `.text` and any
custom section declared with the `x` flag — and zero bytes elsewhere.

Data directives are allowed in `.text` (they emit literal bytes). In `.bss`,
only `.zero`/`.space`, alignment directives, `.globl`/`.global`, and section
switches are permitted.

### Instructions

The mnemonic is the first token after any labels and is case-insensitive.
Operands are comma-separated, destination first.

Registers may be written `x0`–`x31` or by ABI name:

| Name        | Number |
| ----------- | ------ |
| `zero`      | 0      |
| `ra`        | 1      |
| `sp`        | 2      |
| `gp`        | 3      |
| `tp`        | 4      |
| `t0`–`t2`   | 5–7    |
| `s0` / `fp` | 8      |
| `s1`        | 9      |
| `a0`–`a7`   | 10–17  |
| `s2`–`s11`  | 18–27  |
| `t3`–`t6`   | 28–31  |

`csrr*` instructions accept a **CSR name** in their CSR operand (or a numeric
address `0`–`4095`). The name table is curated and non-exhaustive; no privilege
or accessibility checking is performed. `csrrw`/`csrrs`/`csrrc` use the source
order `(rd, csr, rs1)`.

### Address operands

Memory operands use `offset(base)`; the offset may be omitted (`(base)` means
offset `0`) and the base must be a register.

```asm
ld  x1, 8(x2)
sd  x3, -4(sp)
```

### Numeric literals

- Decimal: `42`, `-1`
- Hexadecimal: `0xFF`, `-0x100`
- Binary: `0b1010`
- Octal: `0o77`

A leading `+`/`-` is accepted for every base, and underscores may separate
digits (`0xdead_beef`).

### Symbol references and relocation operators

Wherever an address or immediate is expected, a symbol (or `symbol±constant`)
may appear instead of a literal. Symbol references produce ELF relocations and
are emitted with a zero placeholder.

The psABI operators are supported:

| Operator    | Relocation                          | Allowed forms |
| ----------- | ----------------------------------- | ------------- |
| `%hi(sym)`  | `R_RISCV_HI20`                      | U-type only   |
| `%lo(sym)`  | `R_RISCV_LO12_I` / `R_RISCV_LO12_S` | I/S-type      |
| `%pcrel_hi` | `R_RISCV_PCREL_HI20`                | U-type only   |
| `%pcrel_lo` | `R_RISCV_PCREL_LO12_I` / `_S`       | I/S-type      |

```asm
lui  x1, %hi(base)
addi x1, x1, %lo(base)
```

An operator written in a field that cannot carry it is an error: `%hi` and
`%pcrel_hi` are U-type only, and `%lo`/`%pcrel_lo` may not be used with a
U-type instruction (`lui`, `auipc`), a branch or jump, or a compressed
instruction. `%hi`/`%lo` over an integer literal (`lui x1, %hi(0x1234)`) is
folded at assembly time and emits no relocation, but it is still checked
against the field it is written in. `%pcrel_hi`/`%pcrel_lo` require a symbol: a
PC-relative offset has no constant value.

### `li`

`li` accepts a **numeric constant only**, not a symbol:

```asm
li x1, 42       # OK
li x1, 0x800    # OK
li x1, label    # ERROR
```

It emits a single 4-byte `addi` when the value fits a 12-bit signed immediate;
larger values expand to a deterministic `addi`/`slli` sequence, up to 44 bytes
for 64-bit immediates. The immediate may be any signed or unsigned 64-bit value
(`-2^63` through `2^64-1`); wider values are rejected.

---

## Output format

The output is always ELF64 ET_REL with:

- Content sections in order `.text`, `.data`, `.rodata` (`.bss` is `NOBITS`),
  followed by any other named sections.
- A `.rela.<section>` for any content section that carries relocations
  (e.g. `.rela.text`, `.rela.data`, `.rela.mydata`).
- `.symtab` (local/global symbols) and `.strtab`.
- `.shstrtab`.
- A `.riscv.attributes` section by default (`--mno-arch-attr` to omit).
- `EF_RISCV_RVC` set when any compressed instruction is present.

Relocation types used: `R_RISCV_32`, `R_RISCV_64`, `R_RISCV_BRANCH`,
`R_RISCV_JAL`, `R_RISCV_PCREL_HI20`, `R_RISCV_PCREL_LO12_I`,
`R_RISCV_PCREL_LO12_S`, `R_RISCV_HI20`, `R_RISCV_LO12_I`, `R_RISCV_LO12_S`.

---

## Unsupported features

- Linker relaxation and `R_RISCV_RELAX`/`R_RISCV_ALIGN`.
- `.include`, `.file`, `.type`, `.size`, `.fill`, `.set`.
- General expression evaluation (only direct symbol references and
  `symbol±constant`).
- Symbol assignment (`name = expr`) is rejected.
- Debug information, PIC/shared-library output, dynamic linking, big-endian output.
- RV32-only encodings.
- CSR privilege/read-only/accessibility checking.

---

## Library API

The package root exports `assemble`, `link`, and the `LinkOptions` type.

### `assemble()`

```ts
import { assemble } from 'risc-v-asm';

async function* assemble(
  input: string | readonly string[],
  options?: AssembleOptions
): AsyncGenerator<Uint8Array>;
```

`assemble` is an **async generator**, not a promise. Do not await the call
itself; consume the byte stream with `for await`, `Readable.from`, or another
async-iterable consumer. Validation, layout, and encoding begin when iteration
starts.

### Input

- A **string is always assembly source text**, even if it looks like a path.
  LF and CRLF line endings are accepted.
- A **readonly string array is file paths**, assembled in order; labels may
  cross file boundaries.
- An **empty array is empty source**. The library never reads stdin.

### Options

| Option       | Type                          | Default | Description                                               |
| ------------ | ----------------------------- | ------- | --------------------------------------------------------- |
| `defsym`     | `readonly string[]`           | `[]`    | `symbol=value` absolute definitions                       |
| `marchAttr`  | `boolean`                     | `true`  | Emit the `.riscv.attributes` section; `false` disables it |
| `extensions` | `ReadonlySet<string> \| null` | `null`  | Allowed ISA extension set; `null`/absent = unrestricted   |

`AssembleOptions` is not itself exported.

The CLI parses and validates `--march=ISA` into an extension set. Programmatic
callers pass that set directly through `extensions`; there is no ISA-string
parsing inside the library. For example, the equivalent of `-march=rv64imc` is
`new Set(['i', 'm', 'c'])`, and `g`-expanded sets must already include the
implied extensions.

`defsym` values accept the same syntax as source integer literals and must be
nonnegative safe integers. A `defsym` that names an already-defined source
label is an error.

### Example

```ts
import { writeFile } from 'node:fs/promises';
import { assemble } from 'risc-v-asm';

const chunks: Uint8Array[] = [];
for await (const chunk of assemble('addi x1, x0, 42\nnop')) {
  chunks.push(chunk);
}
await writeFile('program.o', Buffer.concat(chunks));
```

Assemble files with options:

```ts
import { assemble } from 'risc-v-asm';

const object = assemble(['startup.s', 'main.s'], {
  defsym: ['stack_top=0x8001_0000'],
  extensions: new Set(['i', 'm']),
  marchAttr: false,
});
for await (const chunk of object) process.stdout.write(chunk);
```

### Errors

Errors are raised while the generator is consumed, with source locations
reported as `name:line:` (line numbers are 1-based). Malformed `defsym` values
fail before input is opened. Unknown mnemonics, unsupported directives,
malformed or duplicate labels, invalid `li` operands, out-of-range values,
operator/format mismatches, and address overflow all fail during iteration.

### Streaming behavior

- `.text` bytes are streamed one instruction chunk at a time.
- `.data` and `.rodata` bytes are buffered until all instructions are emitted.
- Relocation records and symbol/string tables are proportional to symbol
  count.

### `link()`

```ts
import { link } from 'risc-v-asm';
import type { LinkOptions } from 'risc-v-asm';

async function* link(
  input: readonly (string | Uint8Array)[],
  options?: LinkOptions
): AsyncGenerator<Uint8Array>;
```

`link` is a direct async generator. Its array may mix object-file paths and
complete in-memory ET_REL objects. Singleton non-array inputs and empty arrays
are rejected when iteration starts. The library never reads stdin.

Path inputs are decoded through random-access positional reads on a file handle
that remains open throughout decoding. In-memory inputs may be subarray views;
retained section bytes are independently copied. All 64-bit ELF addresses,
sizes, offsets, symbol values, and relocation addends use `bigint`.

| Option           | Type                          | Default    | Description                                      |
| ---------------- | ----------------------------- | ---------- | ------------------------------------------------ |
| `entry`          | `string`                      | `_start`   | Entry symbol; script `ENTRY` changes the default |
| `textStart`      | `bigint`                      | `0x10000n` | Conventional `.text` base address                |
| `dataStart`      | `bigint`                      | sequential | Conventional `.data` base address                |
| `defsym`         | `ReadonlyMap<string, bigint>` | empty      | Additional absolute strong global definitions    |
| `script`         | `string`                      | absent     | Linker-script **text**, not a path               |
| `allowUndefined` | `boolean`                     | `false`    | Permit unresolved symbols                        |

The linker decodes each ET_REL input independently rather than consuming the
assembler's internal layout structures. It merges and places sections, resolves
strong/weak/absolute symbols, applies the supported `R_RISCV_*` relocations, and
writes an ET_EXEC image with RX/RW `PT_LOAD` segments and a non-executable
`PT_GNU_STACK` declaration. Relocations into NOBITS outputs are rejected rather
than silently discarded.

```ts
import { readFile, writeFile } from 'node:fs/promises';
import { link } from 'risc-v-asm';

const object = await readFile('program.o');
const chunks: Uint8Array[] = [];
for await (const chunk of link([object], { textStart: 0x10000n })) {
  chunks.push(chunk);
}
await writeFile('program', Buffer.concat(chunks));
```

The same linker-script subset and limitations documented for the CLI apply to
`options.script`. The CLI owns script-file reading and string-to-`bigint`
conversion; the library accepts structured maps, addresses, and script text.

---

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for the development setup, the
validation commands (`npm run check` is the gate), and the pull-request
workflow. [`AGENTS.md`](./AGENTS.md) documents the module boundaries, export
rules, and instruction-registry conventions that changes are expected to
follow.

## References

- [RISC-V technical specifications](https://riscv.org/technical/specifications/)
- [RISC-V ELF psABI](https://github.com/riscv-non-isa/riscv-elf-psabi-doc)
- [RISC-V opcode encodings](https://github.com/riscv/riscv-opcodes)

## License

Apache-2.0. Copyright 2026 Raymond Lam.
