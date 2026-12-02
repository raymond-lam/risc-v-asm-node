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

// Integer-register spellings and CSR name-to-address mappings.  The integer-
// register vocabulary is used to classify source operands and to supply
// encoder register numbers; CSR names are resolved through this map in
// assemble/operands.ts.

const REGISTERS: ReadonlyMap<string, number> = new Map([
  ['zero', 0],
  ['ra', 1],
  ['sp', 2],
  ['gp', 3],
  ['tp', 4],
  ['t0', 5],
  ['t1', 6],
  ['t2', 7],
  ['s0', 8],
  ['fp', 8],
  ['s1', 9],
  ['a0', 10],
  ['a1', 11],
  ['a2', 12],
  ['a3', 13],
  ['a4', 14],
  ['a5', 15],
  ['a6', 16],
  ['a7', 17],
  ['s2', 18],
  ['s3', 19],
  ['s4', 20],
  ['s5', 21],
  ['s6', 22],
  ['s7', 23],
  ['s8', 24],
  ['s9', 25],
  ['s10', 26],
  ['s11', 27],
  ['t3', 28],
  ['t4', 29],
  ['t5', 30],
  ['t6', 31],
]);

/** Match x0 through x31: one digit, 10-29, or 30-31. */
const X_REGISTER = /^x(?:[0-9]|[12][0-9]|3[01])$/;

/**
 * Determine whether text names an integer register or ABI alias.
 *
 * @param text - Potential register spelling.
 * @returns True when the spelling names x0-x31 or a supported ABI alias.
 */
export const isRegisterText = (text: string): boolean => {
  const normalized = text.toLowerCase();
  return X_REGISTER.test(normalized) || REGISTERS.has(normalized);
};

/**
 * Resolve a register spelling to its hardware number.
 *
 * @param text - Register spelling such as `x10`, `a0`, or `sp`.
 * @returns The register number, or zero for an unknown spelling.  Signature
 * selection and source validation reject unknown spellings before encoding.
 */
export const resolveRegister = (text: string): number => {
  const normalized = text.toLowerCase();
  if (X_REGISTER.test(normalized)) return Number(normalized.slice(1));
  return REGISTERS.get(normalized) ?? 0;
};

/**
 * Curated, non-exhaustive map of lowercased canonical CSR names to 12-bit
 * addresses. Coverage follows the RISC-V Privileged spec (including H, Sstc,
 * Smstateen, Smepmp), the vector and floating-point CSRs, and the debug/trigger
 * CSRs. Any CSR not listed can still be addressed numerically (0..4095). No
 * privilege, read/write, or accessibility checking is performed.
 */
export const CSR_NAMES: ReadonlyMap<string, number> = new Map([
  ['fflags', 0x001],
  ['frm', 0x002],
  ['fcsr', 0x003],

  ['vstart', 0x008],
  ['vxsat', 0x009],
  ['vxrm', 0x00a],
  ['vcsr', 0x00f],

  ['cycle', 0xc00],
  ['time', 0xc01],
  ['instret', 0xc02],
  ['cycleh', 0xc80],
  ['timeh', 0xc81],
  ['instreth', 0xc82],

  ['vl', 0xc20],
  ['vtype', 0xc21],
  ['vlenb', 0xc22],

  ['sstatus', 0x100],
  ['sedeleg', 0x102],
  ['sideleg', 0x103],
  ['sie', 0x104],
  ['stvec', 0x105],
  ['scounteren', 0x106],
  ['senvcfg', 0x10a],
  ['sscratch', 0x140],
  ['sepc', 0x141],
  ['scause', 0x142],
  ['stval', 0x143],
  ['sip', 0x144],
  ['satp', 0x180],

  ['mstatus', 0x300],
  ['misa', 0x301],
  ['medeleg', 0x302],
  ['mideleg', 0x303],
  ['mie', 0x304],
  ['mtvec', 0x305],
  ['mcounteren', 0x306],
  ['menvcfg', 0x30a],
  ['mstatush', 0x310],
  ['mscratch', 0x340],
  ['mepc', 0x341],
  ['mcause', 0x342],
  ['mtval', 0x343],
  ['mip', 0x344],
  ['mcountinhibit', 0x320],
  ['mcycle', 0xb00],
  ['minstret', 0xb02],
  ['mcycleh', 0xb80],
  ['minstreth', 0xb82],
  ['mvendorid', 0xf11],
  ['marchid', 0xf12],
  ['mimpid', 0xf13],
  ['mhartid', 0xf14],
  ['mconfigptr', 0xf15],

  ['pmpcfg0', 0x3a0],
  ['pmpcfg1', 0x3a1],
  ['pmpcfg2', 0x3a2],
  ['pmpcfg3', 0x3a3],
  ...Array.from({ length: 64 }, (_, index) => [`pmpaddr${index}`, 0x3b0 + index] as const),

  // Smstateen / Smepmp / Sstc additions.
  ['mstateen0', 0x30c],
  ['mstateen1', 0x30d],
  ['mstateen2', 0x30e],
  ['mstateen3', 0x30f],
  ['sstateen0', 0x10c],
  ['sstateen1', 0x10d],
  ['sstateen2', 0x10e],
  ['sstateen3', 0x10f],
  ['menvcfgh', 0x31a],
  ['senvcfgh', 0x11a],
  ['mseccfg', 0x747],
  ['mseccfgh', 0x757],
  ['stimecmp', 0x14d],
  ['vstimecmp', 0x24d],

  // Debug / trigger CSRs.
  ['dcsr', 0x7b0],
  ['dpc', 0x7c1],
  ['dscratch0', 0x7b2],
  ['dscratch1', 0x7b3],
  ['tselect', 0x7a0],
  ['tdata1', 0x7a1],
  ['tdata2', 0x7a2],
  ['tdata3', 0x7a3],

  ['hstatus', 0x200],
  ['hedeleg', 0x202],
  ['hideleg', 0x203],
  ['hie', 0x204],
  ['htimedelta', 0x605],
  ['hcounteren', 0x606],
  ['hgeie', 0x607],
  ['henvcfg', 0x60a],
  ['htval', 0x643],
  ['hip', 0x644],
  ['hvip', 0x645],
  ['htinst', 0x64a],
  ['hgatp', 0x680],
  ['hgeip', 0xe12],
]);
