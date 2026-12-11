import assert from 'node:assert/strict';
import test from 'node:test';

import {
  encodeAddUw,
  encodeAddi,
  encodeAddiw,
  encodeAndi,
  encodeAuipc,
  encodeBeq,
  encodeBge,
  encodeBgeu,
  encodeBlt,
  encodeBltu,
  encodeBne,
  encodeCsrrc,
  encodeCsrrci,
  encodeCsrrs,
  encodeCsrrsi,
  encodeCsrrw,
  encodeCsrrwi,
  encodeFence,
  encodeFleD,
  encodeFleH,
  encodeFleQ,
  encodeFleS,
  encodeFltD,
  encodeFltH,
  encodeFltQ,
  encodeFltS,
  encodeFsgnjD,
  encodeFsgnjH,
  encodeFsgnjQ,
  encodeFsgnjS,
  encodeFsgnjnD,
  encodeFsgnjnH,
  encodeFsgnjnQ,
  encodeFsgnjnS,
  encodeFsgnjxD,
  encodeFsgnjxH,
  encodeFsgnjxQ,
  encodeFsgnjxS,
  encodeJal as encodeJalCanonical,
  encodeJalr,
  encodeLd,
  encodePackw,
  encodeSlli,
  encodeSlt,
  encodeSltiu,
  encodeSltu,
  encodeSub,
  encodeSubw,
  encodeVfsgnjnVv,
  encodeVfsgnjxVv,
  encodeVl1re8V,
  encodeVl2re8V,
  encodeVl4re8V,
  encodeVl8re8V,
  encodeVmandMm,
  encodeVmfleVv,
  encodeVmfltVv,
  encodeVmnandMm,
  encodeVmseqVv,
  encodeVmsgtVi,
  encodeVmsgtuVi,
  encodeVmsleVi,
  encodeVmsleVv,
  encodeVmsleuVi,
  encodeVmsleuVv,
  encodeVmsltVv,
  encodeVmsltVx,
  encodeVmsltuVv,
  encodeVmsltuVx,
  encodeVmsneVv,
  encodeVmxnorMm,
  encodeVmxorMm,
  encodeVnsrlWx,
  encodeVrsubVx,
  encodeVwaddVx,
  encodeVwadduVx,
  encodeVxorVi,
  encodeXori,
} from '#assemble/instructions/canonical';
import {
  encodeBeqz,
  encodeBgez,
  encodeBgt,
  encodeBgtu,
  encodeBgtz,
  encodeBle,
  encodeBleu,
  encodeBlez,
  encodeBltz,
  encodeBnez,
  encodeCall,
  encodeCsrc,
  encodeCsrci,
  encodeCsrr,
  encodeCsrs,
  encodeCsrsi,
  encodeCsrw,
  encodeCsrwi,
  encodeFabsD,
  encodeFabsH,
  encodeFabsQ,
  encodeFabsS,
  encodeFgeD,
  encodeFgeH,
  encodeFgeQ,
  encodeFgeS,
  encodeFgtD,
  encodeFgtH,
  encodeFgtQ,
  encodeFgtS,
  encodeFmvD,
  encodeFmvH,
  encodeFmvQ,
  encodeFmvS,
  encodeFnegD,
  encodeFnegH,
  encodeFnegQ,
  encodeFnegS,
  encodeFrcsr,
  encodeFrflags,
  encodeFrrm,
  encodeJump,
  encodeLa,
  encodeLga,
  encodeLi,
  encodeLla,
  encodeMv,
  encodeNeg,
  encodeNegw,
  encodeNop,
  encodeNot,
  encodePause,
  encodeRdcycle,
  encodeRdcycleh,
  encodeRdinstret,
  encodeRdinstreth,
  encodeRdtime,
  encodeRdtimeh,
  encodeRet,
  encodeSeqz,
  encodeSgt,
  encodeSgtu,
  encodeSgtz,
  encodeSltz,
  encodeSnez,
  encodeTail,
  encodeVfabsV,
  encodeVfnegV,
  encodeVl1rV,
  encodeVl2rV,
  encodeVl4rV,
  encodeVl8rV,
  encodeVmclrM,
  encodeVmfgeVv,
  encodeVmfgtVv,
  encodeVmmvM,
  encodeVmnotM,
  encodeVmsetM,
  encodeVmsgeVi,
  encodeVmsgeVv,
  encodeVmsgeVx,
  encodeVmsgeuVi,
  encodeVmsgeuVv,
  encodeVmsgeuVx,
  encodeVmsgtVv,
  encodeVmsgtuVv,
  encodeVmsltVi,
  encodeVmsltuVi,
  encodeVncvtXXW,
  encodeVnegV,
  encodeVnotV,
  encodeVwcvtXXV,
  encodeVwcvtuXXV,
  encodeZextB,
  encodeZextH,
  encodeZextW,
} from '#assemble/instructions/pseudo';
import * as pseudo from '#assemble/instructions/pseudo';

const concat = (...instructions: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(
    instructions.reduce((length, instruction) => length + instruction.length, 0)
  );
  let offset = 0;
  for (const instruction of instructions) {
    result.set(instruction, offset);
    offset += instruction.length;
  }
  return result;
};

const assertBytes = (actual: Uint8Array, expected: Uint8Array): void => {
  assert.deepEqual(actual, expected);
};

test('known-good nop and mv controls use RV64I aliases', () => {
  assertBytes(encodeNop(), encodeAddi(0, 0, 0));
  assertBytes(encodeMv(9, 10), encodeAddi(9, 10, 0));
});

test('negw uses subw rather than sub', () => {
  assertBytes(encodeNegw(9, 10), encodeSubw(9, 0, 10));
});

test("zext.b and zext.h use the frozen manual's canonical mappings", () => {
  assertBytes(encodeZextB(9, 10), encodeAndi(9, 10, 255));
  assertBytes(encodeZextH(9, 10), encodePackw(9, 10, 0));
});

test('pause uses its required fence fields', () => {
  assertBytes(encodePause(), encodeFence(0, 0x1, 0, 0, 0));
});

test('la and lla use auipc plus addi for local addresses', () => {
  const expected = concat(encodeAuipc(5, 0x12345), encodeAddi(5, 5, -2048));
  assertBytes(encodeLa(5, 0x12345, -2048), expected);
  assertBytes(encodeLla(5, 0x12345, -2048), expected);
});

test('tail uses x6 as its default scratch register', () => {
  assertBytes(encodeTail(0x12345, -2048), concat(encodeAuipc(6, 0x12345), encodeJalr(0, 6, -2048)));
});

test('call with an explicit link register is a known-good control', () => {
  assertBytes(
    encodeCall(1, 0x12345, -2048),
    concat(encodeAuipc(1, 0x12345), encodeJalr(1, 1, -2048))
  );
});

const expectedLi = (rd: number, value: bigint): Uint8Array => {
  const normalized = BigInt.asIntN(64, value);
  if (normalized >= -2048n && normalized <= 2047n) {
    return encodeAddi(rd, 0, Number(normalized));
  }

  const unsigned = BigInt.asUintN(64, normalized);
  const instructions: Uint8Array[] = [encodeAddi(rd, 0, Number(normalized >> 55n))];
  for (let shift = 44n; shift >= 0n; shift -= 11n) {
    instructions.push(
      encodeSlli(rd, rd, 11),
      encodeAddi(rd, rd, Number((unsigned >> shift) & 0x7ffn))
    );
  }
  return concat(...instructions);
};

/** Split a 64-bit value into the unsigned 32-bit halves `encodeLi` takes. */
const liHalves = (value: bigint): [number, number] => [
  Number(BigInt.asUintN(32, value >> 32n)),
  Number(BigInt.asUintN(32, value)),
];

test('li handles RV64 boundaries with the specified generic expansion', () => {
  const values = [
    0n,
    1n,
    -1n,
    2047n,
    2048n,
    -2048n,
    -2049n,
    0x7fff_ffffn,
    0x8000_0000n,
    -0x8000_0000n,
    -0x8000_0001n,
    0x7fff_ffff_ffff_ffffn,
    0xffff_ffff_ffff_ffffn,
    -0x8000_0000_0000_0000n,
  ];
  for (const value of values) {
    assertBytes(encodeLi(9, ...liHalves(value)), expectedLi(9, value));
  }
});

test('li keeps full 64-bit precision for values above 2^53', () => {
  // 2^63-1 rounds up to 2^63 as a JavaScript number, so a lossy path would
  // silently emit 0x8000_0000_0000_0000 instead.
  const max = 0x7fff_ffff_ffff_ffffn;
  assertBytes(encodeLi(9, ...liHalves(max)), expectedLi(9, max));
  assert.notDeepEqual(encodeLi(9, ...liHalves(max)), expectedLi(9, 0x8000_0000_0000_0000n));
});

test('sext.w remains the RV64 addiw alias', async () => {
  const { encodeSextW } = await import('#assemble/instructions/pseudo');
  assertBytes(encodeSextW(9, 10), encodeAddiw(9, 10, 0));
});

test('j and jump use their distinct canonical expansions', () => {
  assertBytes(pseudo.encodeJ(0x12345), encodeJalCanonical(0, 0x12345));
  assertBytes(
    encodeJump(6, 0x12345, -2048),
    concat(encodeAuipc(6, 0x12345), encodeJalr(0, 6, -2048))
  );
});

test('vector unary aliases use unmasked canonical operands', () => {
  assertBytes(encodeVfnegV(3, 4), encodeVfsgnjnVv(1, 4, 4, 3));
  assertBytes(encodeVfabsV(3, 4), encodeVfsgnjxVv(1, 4, 4, 3));
  assertBytes(encodeVnegV(3, 4), encodeVrsubVx(1, 4, 0, 3));
  assertBytes(encodeVnotV(3, 4, 0), encodeVxorVi(0, 4, -1, 3));
});

test('vector mask and whole-register aliases preserve operand order', () => {
  assertBytes(encodeVmmvM(3, 4), encodeVmandMm(4, 4, 3));
  assertBytes(encodeVmnotM(3, 4), encodeVmnandMm(4, 4, 3));
  assertBytes(encodeVl1rV(3, 5), encodeVl1re8V(5, 3));
});

test('vector immediate comparison aliases handle normal and zero cases', () => {
  assertBytes(encodeVmsgeVi(3, 4, 8, 0), encodeVmsgtVi(0, 4, 7, 3));
  assertBytes(encodeVmsgeuVi(3, 4, 8, 0), encodeVmsgtuVi(0, 4, 7, 3));
  assertBytes(encodeVmsgeuVi(3, 4, 0, 0), encodeVmseqVv(0, 4, 4, 3));
  assertBytes(encodeVmsltVi(3, 4, 8, 0), encodeVmsleVi(0, 4, 7, 3));
  assertBytes(encodeVmsltuVi(3, 4, 8, 0), encodeVmsleuVi(0, 4, 7, 3));
  assertBytes(encodeVmsltuVi(3, 4, 0, 0), encodeVmsneVv(0, 4, 4, 3));
});

test('vector register comparisons swap va and vb', () => {
  assertBytes(encodeVmsgeVv(3, 4, 5, 0), encodeVmsleVv(0, 5, 4, 3));
  assertBytes(encodeVmsgeuVv(3, 4, 5, 0), encodeVmsleuVv(0, 5, 4, 3));
  assertBytes(encodeVmsgtVv(3, 4, 5, 0), encodeVmsltVv(0, 5, 4, 3));
  assertBytes(encodeVmsgtuVv(3, 4, 5, 0), encodeVmsltuVv(0, 5, 4, 3));
});

test('vmsge.vx normal expansion follows the manual form', () => {
  assertBytes(encodeVmsgeVx(3, 4, 5), concat(encodeVmsltVx(1, 4, 5, 3), encodeVmnandMm(3, 3, 3)));
});

test('vmsgeu.vx normal expansion follows the manual form', () => {
  assertBytes(encodeVmsgeuVx(3, 4, 5), concat(encodeVmsltuVx(1, 4, 5, 3), encodeVmnandMm(3, 3, 3)));
});

test('vector conversion aliases use x0 as the scalar source', () => {
  assertBytes(encodeVncvtXXW(3, 4, 0), encodeVnsrlWx(0, 4, 0, 3));
  assertBytes(encodeVwcvtXXV(3, 4, 0), encodeVwaddVx(0, 4, 0, 3));
  assertBytes(encodeVwcvtuXXV(3, 4, 0), encodeVwadduVx(0, 4, 0, 3));
});

test('lga uses auipc plus ld for global addresses', () => {
  assertBytes(encodeLga(5, 0x12345, -2048), concat(encodeAuipc(5, 0x12345), encodeLd(5, 5, -2048)));
});

test('not negates with xori and an all-ones immediate', () => {
  assertBytes(encodeNot(3, 4), encodeXori(3, 4, -1));
});

test('neg subtracts the operand from x0', () => {
  assertBytes(encodeNeg(3, 4), encodeSub(3, 0, 4));
});

test('zext.w zero-extends through add.uw with x0', () => {
  assertBytes(encodeZextW(3, 4), encodeAddUw(3, 4, 0));
});

test('seqz compares the operand against 1 unsigned', () => {
  assertBytes(encodeSeqz(3, 4), encodeSltiu(3, 4, 1));
});

test('snez compares x0 against the operand', () => {
  assertBytes(encodeSnez(3, 4), encodeSltu(3, 0, 4));
});

test('sltz compares the operand against x0', () => {
  assertBytes(encodeSltz(3, 4), encodeSlt(3, 4, 0));
});

test('sgtz compares x0 against the operand', () => {
  assertBytes(encodeSgtz(3, 4), encodeSlt(3, 0, 4));
});

test('sgt swaps the operands into slt', () => {
  assertBytes(encodeSgt(3, 4, 5), encodeSlt(3, 5, 4));
});

test('sgtu swaps the operands into sltu', () => {
  assertBytes(encodeSgtu(3, 4, 5), encodeSltu(3, 5, 4));
});

test('ret returns through jalr x0, 0(ra)', () => {
  assertBytes(encodeRet(), encodeJalr(0, 1, 0));
});

test('beqz branches against x0 as the second operand', () => {
  assertBytes(encodeBeqz(4, 0, 8), encodeBeq(0, 4, 0, 8));
});

test('bnez branches against x0 as the second operand', () => {
  assertBytes(encodeBnez(4, 0, 8), encodeBne(0, 4, 0, 8));
});

test('blez inverts to bge with x0 on the left', () => {
  assertBytes(encodeBlez(4, 0, 8), encodeBge(0, 0, 4, 8));
});

test('bgez keeps the operand on the left', () => {
  assertBytes(encodeBgez(4, 0, 8), encodeBge(0, 4, 0, 8));
});

test('bltz keeps the operand on the left', () => {
  assertBytes(encodeBltz(4, 0, 8), encodeBlt(0, 4, 0, 8));
});

test('bgtz inverts to blt with x0 on the left', () => {
  assertBytes(encodeBgtz(4, 0, 8), encodeBlt(0, 0, 4, 8));
});

test('bgt swaps the operands into blt', () => {
  assertBytes(encodeBgt(4, 5, 0, 8), encodeBlt(0, 5, 4, 8));
});

test('ble swaps the operands into bge', () => {
  assertBytes(encodeBle(4, 5, 0, 8), encodeBge(0, 5, 4, 8));
});

test('bgtu swaps the operands into bltu', () => {
  assertBytes(encodeBgtu(4, 5, 0, 8), encodeBltu(0, 5, 4, 8));
});

test('bleu swaps the operands into bgeu', () => {
  assertBytes(encodeBleu(4, 5, 0, 8), encodeBgeu(0, 5, 4, 8));
});

test('fmv.h is fsgnj.h with both sources equal', () => {
  assertBytes(encodeFmvH(3, 4), encodeFsgnjH(3, 4, 4));
});

test('fabs.h is fsgnjx.h with both sources equal', () => {
  assertBytes(encodeFabsH(3, 4), encodeFsgnjxH(3, 4, 4));
});

test('fneg.h is fsgnjn.h with both sources equal', () => {
  assertBytes(encodeFnegH(3, 4), encodeFsgnjnH(3, 4, 4));
});

test('fgt.h swaps the operands into flt.h', () => {
  assertBytes(encodeFgtH(3, 4, 5), encodeFltH(3, 5, 4));
});

test('fge.h swaps the operands into fle.h', () => {
  assertBytes(encodeFgeH(3, 4, 5), encodeFleH(3, 5, 4));
});

test('fmv.s is fsgnj.s with both sources equal', () => {
  assertBytes(encodeFmvS(3, 4), encodeFsgnjS(3, 4, 4));
});

test('fabs.s is fsgnjx.s with both sources equal', () => {
  assertBytes(encodeFabsS(3, 4), encodeFsgnjxS(3, 4, 4));
});

test('fneg.s is fsgnjn.s with both sources equal', () => {
  assertBytes(encodeFnegS(3, 4), encodeFsgnjnS(3, 4, 4));
});

test('fgt.s swaps the operands into flt.s', () => {
  assertBytes(encodeFgtS(3, 4, 5), encodeFltS(3, 5, 4));
});

test('fge.s swaps the operands into fle.s', () => {
  assertBytes(encodeFgeS(3, 4, 5), encodeFleS(3, 5, 4));
});

test('fmv.d is fsgnj.d with both sources equal', () => {
  assertBytes(encodeFmvD(3, 4), encodeFsgnjD(3, 4, 4));
});

test('fabs.d is fsgnjx.d with both sources equal', () => {
  assertBytes(encodeFabsD(3, 4), encodeFsgnjxD(3, 4, 4));
});

test('fneg.d is fsgnjn.d with both sources equal', () => {
  assertBytes(encodeFnegD(3, 4), encodeFsgnjnD(3, 4, 4));
});

test('fgt.d swaps the operands into flt.d', () => {
  assertBytes(encodeFgtD(3, 4, 5), encodeFltD(3, 5, 4));
});

test('fge.d swaps the operands into fle.d', () => {
  assertBytes(encodeFgeD(3, 4, 5), encodeFleD(3, 5, 4));
});

test('fmv.q is fsgnj.q with both sources equal', () => {
  assertBytes(encodeFmvQ(3, 4), encodeFsgnjQ(3, 4, 4));
});

test('fabs.q is fsgnjx.q with both sources equal', () => {
  assertBytes(encodeFabsQ(3, 4), encodeFsgnjxQ(3, 4, 4));
});

test('fneg.q is fsgnjn.q with both sources equal', () => {
  assertBytes(encodeFnegQ(3, 4), encodeFsgnjnQ(3, 4, 4));
});

test('fgt.q swaps the operands into flt.q', () => {
  assertBytes(encodeFgtQ(3, 4, 5), encodeFltQ(3, 5, 4));
});

test('fge.q swaps the operands into fle.q', () => {
  assertBytes(encodeFgeQ(3, 4, 5), encodeFleQ(3, 5, 4));
});

test('rdcycle reads the cycle CSR through csrrs with x0', () => {
  assertBytes(encodeRdcycle(3), encodeCsrrs(3, 0, 0xc00));
});

test('rdcycleh reads the cycleh CSR through csrrs with x0', () => {
  assertBytes(encodeRdcycleh(3), encodeCsrrs(3, 0, 0xc80));
});

test('rdtime reads the time CSR through csrrs with x0', () => {
  assertBytes(encodeRdtime(3), encodeCsrrs(3, 0, 0xc01));
});

test('rdtimeh reads the timeh CSR through csrrs with x0', () => {
  assertBytes(encodeRdtimeh(3), encodeCsrrs(3, 0, 0xc81));
});

test('rdinstret reads the instret CSR through csrrs with x0', () => {
  assertBytes(encodeRdinstret(3), encodeCsrrs(3, 0, 0xc02));
});

test('rdinstreth reads the instreth CSR through csrrs with x0', () => {
  assertBytes(encodeRdinstreth(3), encodeCsrrs(3, 0, 0xc82));
});

test('csrr reads through csrrs with x0', () => {
  assertBytes(encodeCsrr(3, 0x300), encodeCsrrs(3, 0, 0x300));
});

test('csrw writes through csrrw with x0 as the destination', () => {
  assertBytes(encodeCsrw(0x300, 4), encodeCsrrw(0, 4, 0x300));
});

test('csrs sets through csrrs with x0 as the destination', () => {
  assertBytes(encodeCsrs(0x300, 4), encodeCsrrs(0, 4, 0x300));
});

test('csrc clears through csrrc with x0 as the destination', () => {
  assertBytes(encodeCsrc(0x300, 4), encodeCsrrc(0, 4, 0x300));
});

test('csrwi writes an immediate through csrrwi', () => {
  assertBytes(encodeCsrwi(0x300, 7), encodeCsrrwi(0, 0x300, 7));
});

test('csrsi sets an immediate through csrrsi', () => {
  assertBytes(encodeCsrsi(0x300, 7), encodeCsrrsi(0, 0x300, 7));
});

test('csrci clears an immediate through csrrci', () => {
  assertBytes(encodeCsrci(0x300, 7), encodeCsrrci(0, 0x300, 7));
});

test('frcsr reads the fcsr CSR through csrrs', () => {
  assertBytes(encodeFrcsr(3), encodeCsrrs(3, 0, 0x003));
});

test('frrm reads the frm CSR through csrrs', () => {
  assertBytes(encodeFrrm(3), encodeCsrrs(3, 0, 0x002));
});

test('frflags reads the fflags CSR through csrrs', () => {
  assertBytes(encodeFrflags(3), encodeCsrrs(3, 0, 0x001));
});

test('vmclr.m xors the mask register with itself', () => {
  assertBytes(encodeVmclrM(3), encodeVmxorMm(3, 3, 3));
});

test('vmset.m xnor-s the mask register with itself', () => {
  assertBytes(encodeVmsetM(3), encodeVmxnorMm(3, 3, 3));
});

test('vmfge.vv swaps the operands into vmfle.vv', () => {
  assertBytes(encodeVmfgeVv(3, 4, 5, 0), encodeVmfleVv(0, 5, 4, 3));
});

test('vmfgt.vv swaps the operands into vmflt.vv', () => {
  assertBytes(encodeVmfgtVv(3, 4, 5, 0), encodeVmfltVv(0, 5, 4, 3));
});

test('vl2r.v loads two whole registers through vl2re8.v', () => {
  assertBytes(encodeVl2rV(3, 4), encodeVl2re8V(4, 3));
});

test('vl4r.v loads four whole registers through vl4re8.v', () => {
  assertBytes(encodeVl4rV(3, 4), encodeVl4re8V(4, 3));
});

test('vl8r.v loads eight whole registers through vl8re8.v', () => {
  assertBytes(encodeVl8rV(3, 4), encodeVl8re8V(4, 3));
});
