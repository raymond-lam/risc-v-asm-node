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

// The linker's ELF package: ET_REL input model and decoder, plus the ET_EXEC
// writer.  `#elf` (src/elf.ts) is the separate, shared low-level constants and
// serializers module used by both the assembler and the linker.

export { default as decode } from '#link/elf/decode';
export { writeExec } from '#link/elf/write';
export type { InputObject, InputSection, InputSymbol } from '#link/elf/types';
