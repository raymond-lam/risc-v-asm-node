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

// Relocation types instruction signatures can require.  Values are assigned by
// the RISC-V psABI; they are metadata for the registry, not encoding operations.

/** Conditional branch to a symbol. */
export const R_RISCV_BRANCH = 16;

/** Unconditional jump to a symbol. */
export const R_RISCV_JAL = 17;

/** High PC-relative 20 bits in a U-type instruction. */
export const R_RISCV_PCREL_HI20 = 23;

/** Low PC-relative 12 bits in an I-type instruction. */
export const R_RISCV_PCREL_LO12_I = 24;

/** Low PC-relative 12 bits in an S-type instruction. */
export const R_RISCV_PCREL_LO12_S = 25;

/** High absolute 20 bits in a U-type instruction. */
export const R_RISCV_HI20 = 26;

/** Low absolute 12 bits in an I-type instruction. */
export const R_RISCV_LO12_I = 27;

/** Low absolute 12 bits in an S-type instruction. */
export const R_RISCV_LO12_S = 28;
