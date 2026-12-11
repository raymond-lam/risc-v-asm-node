import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOperands } from '#assemble/encode/operands';
import { INSTRUCTION_MAP } from '#assemble/instructions';
import type { InstructionSignature } from '#assemble/instructions';

const emptySymbols = new Map<string, number>();
// These unit signatures carry no mnemonic of their own; the label only
// reaches metadata diagnostics.
const noContext = { address: 0, symbols: emptySymbols, mnemonic: 'test' };

type SourceSignature = InstructionSignature['sourceSignature'];

/** Resolve operands through one real registry signature without parsing or encoding. */
const resolveRegistered = (
  mnemonic: string,
  operands: readonly string[],
  sourceSignature?: SourceSignature
): number[] => {
  const entry = INSTRUCTION_MAP.get(mnemonic);
  assert.ok(entry, `missing registry entry ${mnemonic}`);
  const signature =
    sourceSignature === undefined
      ? entry.signatures[0]
      : entry.signatures.find(
          (candidate) =>
            candidate.sourceSignature.length === sourceSignature.length &&
            candidate.sourceSignature.every((type, index) => type === sourceSignature[index])
        );
  assert.ok(signature, `missing requested signature for ${mnemonic}`);
  return resolveOperands(operands, signature, { address: 0, symbols: emptySymbols, mnemonic });
};

// Helper: a single-register signature
const regSig: InstructionSignature = {
  sourceSignature: ['register'],
  encoderSignature: [{ type: 'register', sourceOperand: 0 }],
};

const numSig: InstructionSignature = {
  sourceSignature: ['number'],
  encoderSignature: [{ type: 'number', sourceOperand: 0 }],
};

// ── register resolution ──

test('resolveRegister x0-x31', () => {
  for (let i = 0; i <= 31; i++) {
    const result = resolveOperands([`x${i}`], regSig, noContext);
    assert.strictEqual(result.length, 1);
    assert.strictEqual(result[0], i);
  }
});

test('resolveRegister ABI aliases', () => {
  const check = (name: string, expected: number) => {
    const result = resolveOperands([name], regSig, noContext);
    assert.strictEqual(result[0], expected, `${name} → ${expected}`);
  };
  check('a0', 10);
  check('sp', 2);
  check('gp', 3);
  check('tp', 4);
  check('t0', 5);
  check('t1', 6);
  check('t2', 7);
  check('s0', 8);
  check('fp', 8);
  check('s1', 9);
  check('a1', 11);
  check('a7', 17);
  check('s11', 27);
  check('t6', 31);
  check('zero', 0);
  check('ra', 1);
});

test('resolveRegister unknown returns 0', () => {
  const result = resolveOperands(['badreg'], regSig, noContext);
  assert.strictEqual(result[0], 0);
});

// ── number resolution ──

test('resolveNumber literal', () => {
  const result = resolveOperands(['42'], numSig, noContext);
  assert.strictEqual(result[0], 42);
});

test('resolveNumber symbol', () => {
  const symbols = new Map([['myval', 42]]);
  const result = resolveOperands(['myval'], numSig, { address: 0, symbols, mnemonic: 'test' });
  assert.strictEqual(result[0], 42);
});

test('resolveNumber unknown symbol returns 0', () => {
  const result = resolveOperands(['unknown'], numSig, noContext);
  assert.strictEqual(result[0], 0);
});

test('resolveNumber relative through address offset', () => {
  // Symbol at address 8, current address 16 → relative offset = -8
  const symbols = new Map([['target', 8]]);
  const relSig: InstructionSignature = {
    sourceSignature: ['address'],
    encoderSignature: [
      { type: 'address', sourceOperand: 0, addressPart: 'offset', relative: true },
    ],
  };
  const result = resolveOperands(['target'], relSig, { address: 16, symbols, mnemonic: 'test' });
  assert.strictEqual(result[0], -8);
});

// ── constant ──

test('resolveOperands constant', () => {
  const constSig: InstructionSignature = {
    sourceSignature: [],
    encoderSignature: [{ type: 'constant', value: 1 }],
  };
  const result = resolveOperands([], constSig, noContext);
  assert.deepEqual(result, [1]);
});

// ── numberPart: compressed immediate bit fields ──

const numberPartSig = (
  fields: readonly (readonly [number, number])[],
  signed: boolean,
  nonzero = false
): InstructionSignature => ({
  sourceSignature: ['number'],
  encoderSignature: fields.map((bits) => ({
    type: 'numberPart' as const,
    sourceOperand: 0,
    bits,
    signed,
    nonzero,
  })),
});

// c.li's signed imm[5:0] is split across imm[4:0] and imm[5], so the union covers
// bits 0..5.
const ciSig = numberPartSig(
  [
    [0, 4],
    [5, 5],
  ],
  true
);

test("numberPart splits immediates with two's-complement arithmetic", () => {
  // c.li a0, -1 encodes imm[4:0]=0x1f and imm[5]=1.
  assert.deepEqual(resolveOperands(['-1'], ciSig, noContext), [0x1f, 1]);
  // c.li a0, -32 keeps the sign in bit 5 and leaves imm[4:0] clear.
  assert.deepEqual(resolveOperands(['-32'], ciSig, noContext), [0, 1]);
});

test('numberPart rejects immediates that do not fit its field', () => {
  // 100 and 63 exceed the 5-bit field's signed range of -16..15.
  assert.throws(
    () => resolveOperands(['100'], numberPartSig([[0, 4]], true), noContext),
    /not encodable/
  );
  assert.throws(
    () => resolveOperands(['63'], numberPartSig([[0, 4]], true), noContext),
    /not encodable/
  );
  // The same field read as unsigned holds 0..31.
  assert.deepEqual(resolveOperands(['31'], numberPartSig([[0, 4]], false), noContext), [31]);
  assert.throws(
    () => resolveOperands(['32'], numberPartSig([[0, 4]], false), noContext),
    /not encodable/
  );
});

test('numberPart rejects zero for a union that declares nonzero', () => {
  // c.lui and c.addi4spn reserve zero, so the union rejects it before the
  // alignment and range checks.  Other unions keep accepting zero.
  const luiSig = numberPartSig(
    [
      [17, 17],
      [12, 16],
    ],
    true,
    true
  );
  assert.throws(
    () => resolveOperands(['0'], luiSig, noContext),
    /immediate 0 is not encodable: this encoding requires a nonzero immediate/
  );
  assert.deepEqual(resolveOperands(['4096'], luiSig, noContext), [0, 1]);
  assert.deepEqual(resolveOperands(['0'], ciSig, noContext), [0, 0]);
});

test('numberPart rejects a union that mixes signed and unsigned fields', () => {
  const mixedSig: InstructionSignature = {
    sourceSignature: ['number'],
    encoderSignature: [
      { type: 'numberPart', sourceOperand: 0, bits: [0, 4], signed: true, nonzero: false },
      { type: 'numberPart', sourceOperand: 0, bits: [5, 5], signed: false, nonzero: false },
    ],
  };
  assert.throws(
    () => resolveOperands(['1'], mixedSig, noContext),
    /internal metadata error: test declares both signed and unsigned numberPart fields for operand 0/
  );
});

test('numberPart rejects immediates with nonzero bits below the union', () => {
  // c.lui's imm[17:12] union starts at bit 12: the value is scaled by 4096.
  const luiSig = numberPartSig(
    [
      [17, 17],
      [12, 16],
    ],
    true
  );
  assert.throws(
    () => resolveOperands(['1'], luiSig, noContext),
    /immediate 1 is misaligned: bits 0\.\.11 must be zero/
  );
  assert.deepEqual(resolveOperands(['4096'], luiSig, noContext), [0, 1]);
  // c.addi4spn's single imm[9:2] field starts at bit 2.
  const addi4spnSig = numberPartSig([[2, 9]], false);
  assert.throws(
    () => resolveOperands(['5'], addi4spnSig, noContext),
    /immediate 5 is misaligned: bits 0\.\.1 must be zero/
  );
  assert.deepEqual(resolveOperands(['4'], addi4spnSig, noContext), [1]);
});

// ── address: offset(base) ──

test('resolveAddress offset(base) produces base and offset', () => {
  // ld x1, 8(x2): rd=x1=1, base=x2=2, offset=8
  const loadAddrSig: InstructionSignature = {
    sourceSignature: ['register', 'address'],
    encoderSignature: [
      { type: 'register', sourceOperand: 0 },
      { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
      { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
    ],
  };
  const result = resolveOperands(['x1', '8(x2)'], loadAddrSig, noContext);
  assert.strictEqual(result[0], 1);
  assert.strictEqual(result[1], 2);
  assert.strictEqual(result[2], 8);
});

test('resolveAddress empty offset in offset(base)', () => {
  // ld x1, (x2): offset=0, base=2
  const loadAddrSig: InstructionSignature = {
    sourceSignature: ['register', 'address'],
    encoderSignature: [
      { type: 'register', sourceOperand: 0 },
      { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
      { type: 'address', sourceOperand: 1, addressPart: 'offset', relative: false },
    ],
  };
  const result = resolveOperands(['x1', '(x2)'], loadAddrSig, noContext);
  assert.strictEqual(result[0], 1);
  assert.strictEqual(result[1], 2);
  assert.strictEqual(result[2], 0);
});

// ── address: split immediate (offsetHigh/offsetLow) ──

test('resolveAddress store split immediate offsetHigh/offsetLow', () => {
  // sd x1, 36(x2): offset 36 → high=(36>>5)&0x7f=1, low=36&0x1f=4
  const storeSig: InstructionSignature = {
    sourceSignature: ['register', 'address'],
    encoderSignature: [
      { type: 'register', sourceOperand: 0 },
      { type: 'address', sourceOperand: 1, addressPart: 'base', relative: false },
      { type: 'address', sourceOperand: 1, addressPart: 'offsetHigh', relative: false },
      { type: 'address', sourceOperand: 1, addressPart: 'offsetLow', relative: false },
    ],
  };
  const result = resolveOperands(['x1', '36(x2)'], storeSig, noContext);
  assert.strictEqual(result[0], 1);
  assert.strictEqual(result[1], 2);
  assert.strictEqual(result[2], 1);
  assert.strictEqual(result[3], 4);
});

// ── address: branch offset ──

test('resolveAddress branchOffsetHigh/branchOffsetLow from literal', () => {
  // beq x1, x2, 8: branch offset = 8 (relative)
  // branchOffsetHigh = ((8>>5)&0x3f) | ((8>>12)&1)<<6 = 0 | 0 = 0
  // branchOffsetLow = (((8>>1)&0xf)<<1) | ((8>>11)&1) = (4<<1)|0 = 8
  const branchSig: InstructionSignature = {
    sourceSignature: ['register', 'register', 'address'],
    encoderSignature: [
      { type: 'register', sourceOperand: 0 },
      { type: 'register', sourceOperand: 1 },
      { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetHigh', relative: true },
      { type: 'address', sourceOperand: 2, addressPart: 'branchOffsetLow', relative: true },
    ],
  };
  const result = resolveOperands(['x1', 'x2', '8'], branchSig, noContext);
  assert.strictEqual(result[0], 1);
  assert.strictEqual(result[1], 2);
  assert.strictEqual(result[2], 0);
  assert.strictEqual(result[3], 8);
});

// ── address: jump offset ──

test('resolveAddress jumpOffset from literal', () => {
  // jal 8: jump offset = 8 → jimm20 = 0x800
  const jumpSig: InstructionSignature = {
    sourceSignature: ['address'],
    encoderSignature: [
      { type: 'address', sourceOperand: 0, addressPart: 'jumpOffset', relative: true },
    ],
  };
  const result = resolveOperands(['8'], jumpSig, noContext);
  assert.strictEqual(result[0], 0x800);
});

// ── address: relative addressing ──

test('resolveAddress branchOffset with symbol resolves relative', () => {
  const symbols = new Map([['target', 0x1008]]);
  const ctx = { address: 0x1000, symbols, mnemonic: 'test' };
  const branchSig: InstructionSignature = {
    sourceSignature: ['address'],
    encoderSignature: [
      { type: 'address', sourceOperand: 0, addressPart: 'branchOffsetHigh', relative: true },
      { type: 'address', sourceOperand: 0, addressPart: 'branchOffsetLow', relative: true },
    ],
  };
  // target - current = 0x1008 - 0x1000 = 8
  // branchOffsetHigh = ((8>>5)&0x3f) | ((8>>12)&1)<<6 = 0
  // branchOffsetLow = (((8>>1)&0xf)<<1) | ((8>>11)&1) = 8
  const result = resolveOperands(['target'], branchSig, ctx);
  assert.deepEqual(result, [0, 8]);
});

// ── malformed address ──

test('resolveAddress malformed text with addressPart base returns 0', () => {
  // Bare text without parens when encoder expects base → returns 0
  const badBaseSig: InstructionSignature = {
    sourceSignature: ['address'],
    encoderSignature: [{ type: 'address', sourceOperand: 0, addressPart: 'base', relative: false }],
  };
  const result = resolveOperands(['x2'], badBaseSig, noContext);
  assert.strictEqual(result[0], 0);
});

// ── real registry signatures: ordinary addresses and CSRs ──

test('a negative offset keeps its sign through operand resolution', () => {
  assert.deepEqual(resolveRegistered('lw', ['a0', '-8(sp)'], ['register', 'address']), [10, 2, -8]);
});

test('csrrw accepts CSR names and numeric addresses in (rd, csr, rs1) order', () => {
  assert.deepEqual(resolveRegistered('csrrw', ['a0', 'mstatus', 'a1']), [10, 11, 0x300]);
  assert.deepEqual(resolveRegistered('csrrw', ['a0', '0x300', 'a1']), [10, 11, 0x300]);
  assert.deepEqual(resolveRegistered('csrrw', ['a0', '4095', 'a1']), [10, 11, 0xfff]);
});

test('csrrs and csrrc use (rd, csr, rs1) source operand order', () => {
  assert.deepEqual(resolveRegistered('csrrs', ['a0', 'misa', 'x0']), [10, 0, 0x301]);
  assert.deepEqual(resolveRegistered('csrrc', ['a0', 'mstatus', 'a1']), [10, 11, 0x300]);
});

test('immediate CSR instructions accept CSR names', () => {
  assert.deepEqual(resolveRegistered('csrrwi', ['a0', 'mstatus', '5']), [10, 0x300, 5]);
  assert.deepEqual(resolveRegistered('csrrsi', ['a0', 'mie', '7']), [10, 0x304, 7]);
  assert.deepEqual(resolveRegistered('csrrci', ['a0', 'mcause', '9']), [10, 0x342, 9]);
});

test('CSR pseudo-instructions accept CSR names', () => {
  const cases = [
    ['csrr', ['a0', 'mstatus'], [10, 0x300]],
    ['csrw', ['mstatus', 'a0'], [0x300, 10]],
    ['csrs', ['satp', 'a1'], [0x180, 11]],
    ['csrc', ['fflags', 'a2'], [0x001, 12]],
    ['csrwi', ['mstatus', '3'], [0x300, 3]],
    ['csrsi', ['mie', '4'], [0x304, 4]],
    ['csrci', ['mcause', '5'], [0x342, 5]],
  ] as const;
  for (const [mnemonic, operands, expected] of cases) {
    assert.deepEqual(resolveRegistered(mnemonic, operands), expected, mnemonic);
  }
});

test('CSR operands reject unknown names and out-of-range addresses', () => {
  assert.throws(() => resolveRegistered('csrrw', ['a0', 'notacsr', 'a1']), /unknown CSR/);
  assert.throws(() => resolveRegistered('csrrw', ['a0', '4096', 'a1']), /out of range/);
  assert.throws(() => resolveRegistered('csrrw', ['a0', '-1', 'a1']), /out of range/);
});

// ── real registry signatures: scattered compressed addresses ──

test('compressed load/store address forms resolve the scattered offset fields', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.lw', ['a0', '12(a1)'], address), [10, 11, 2, 1]);
  assert.deepEqual(resolveRegistered('c.sw', ['a0', '12(a1)'], address), [11, 10, 2, 1]);
  assert.deepEqual(resolveRegistered('c.ld', ['a0', '8(a1)'], address), [10, 11, 0, 1]);
  assert.deepEqual(resolveRegistered('c.sd', ['a0', '8(a1)'], address), [11, 10, 1, 0]);
  assert.deepEqual(resolveRegistered('c.fld', ['a0', '8(a1)'], address), [10, 11, 0, 1]);
  assert.deepEqual(resolveRegistered('c.fsd', ['a0', '8(a1)'], address), [11, 10, 0, 1]);
  assert.deepEqual(resolveRegistered('c.lw', ['a0', '4(a1)'], address), [10, 11, 2, 0]);
});

test('compressed load/store address forms reject misaligned offsets', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.throws(
    () => resolveRegistered('c.lw', ['a0', '6(a1)'], address),
    /offset 6 is not encodable: must be a multiple of 4/
  );
  assert.throws(
    () => resolveRegistered('c.fsd', ['a0', '12(a1)'], address),
    /offset 12 is not encodable: must be a multiple of 8/
  );
});

test('c.swsp resolves the scaled byte offset in the scattered CSS field', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.swsp', ['a0', '0(sp)'], address), [10, 0]);
  assert.deepEqual(resolveRegistered('c.swsp', ['a0', '4(sp)'], address), [10, 4]);
  assert.deepEqual(resolveRegistered('c.swsp', ['a0', '12(sp)'], address), [10, 12]);
  assert.deepEqual(resolveRegistered('c.swsp', ['a0', '64(sp)'], address), [10, 1]);
});

test('c.sdsp resolves the scaled byte offset in the scattered CSS field', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.sdsp', ['a0', '8(sp)'], address), [10, 8]);
  assert.deepEqual(resolveRegistered('c.sdsp', ['a0', '16(sp)'], address), [10, 16]);
  assert.deepEqual(resolveRegistered('c.sdsp', ['a0', '64(sp)'], address), [10, 1]);
});

test('c.swsp and c.sdsp keep their raw field forms', () => {
  const raw: SourceSignature = ['number', 'number'];
  assert.deepEqual(resolveRegistered('c.swsp', ['10', '4'], raw), [10, 4]);
  assert.deepEqual(resolveRegistered('c.sdsp', ['10', '4'], raw), [10, 4]);
});

test('c.swsp and c.sdsp reject misaligned and out-of-range offsets', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.throws(
    () => resolveRegistered('c.swsp', ['a0', '6(sp)'], address),
    /must be a multiple of 4/
  );
  assert.throws(
    () => resolveRegistered('c.sdsp', ['a0', '12(sp)'], address),
    /must be a multiple of 8/
  );
  assert.throws(
    () => resolveRegistered('c.swsp', ['a0', '256(sp)'], address),
    /c\.swsp offset must be within 0\.\.252/
  );
  assert.throws(
    () => resolveRegistered('c.sdsp', ['a0', '512(sp)'], address),
    /c\.sdsp offset must be within 0\.\.504/
  );
});

test('c.swsp and c.sdsp require sp as the base register', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.throws(
    () => resolveRegistered('c.swsp', ['a0', '4(a0)'], address),
    /c\.swsp requires sp as base register/
  );
  assert.throws(
    () => resolveRegistered('c.sdsp', ['a0', '8(a0)'], address),
    /c\.sdsp requires sp as base register/
  );
});

test('c.lwsp resolves offset(sp) in the scattered CI fields', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.lwsp', ['a0', '0(sp)'], address), [10, 0, 0]);
  assert.deepEqual(resolveRegistered('c.lwsp', ['a0', '4(sp)'], address), [10, 0, 4]);
  assert.deepEqual(resolveRegistered('c.lwsp', ['a0', '248(sp)'], address), [10, 1, 27]);
});

test('c.ldsp resolves offset(sp) in the scattered CI fields', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.ldsp', ['a0', '0(sp)'], address), [10, 0, 0]);
  assert.deepEqual(resolveRegistered('c.ldsp', ['a0', '8(sp)'], address), [10, 0, 8]);
  assert.deepEqual(resolveRegistered('c.ldsp', ['a0', '496(sp)'], address), [10, 1, 23]);
});

test('c.fldsp resolves offset(sp) like c.ldsp', () => {
  assert.deepEqual(
    resolveRegistered('c.fldsp', ['a0', '8(sp)'], ['register', 'address']),
    [10, 0, 8]
  );
});

test('c.fsdsp resolves offset(sp) in the scattered CSS field', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.fsdsp', ['a0', '8(sp)'], address), [10, 8]);
  assert.deepEqual(resolveRegistered('c.fsdsp', ['a0', '16(sp)'], address), [10, 16]);
});

test('compressed stack loads and stores reject bad offsets and bases', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.throws(
    () => resolveRegistered('c.lwsp', ['a0', '2(sp)'], address),
    /offset 2 is not encodable: must be a multiple of 4/
  );
  assert.throws(
    () => resolveRegistered('c.lwsp', ['a0', '256(sp)'], address),
    /c\.lwsp offset must be within 0\.\.252/
  );
  assert.throws(
    () => resolveRegistered('c.lwsp', ['a0', '4(a0)'], address),
    /c\.lwsp requires sp as base register/
  );
  assert.throws(
    () => resolveRegistered('c.lwsp', ['a0', '4'], address),
    /requires an offset\(sp\) operand/
  );
  assert.throws(
    () => resolveRegistered('c.ldsp', ['a0', '12(sp)'], address),
    /offset 12 is not encodable: must be a multiple of 8/
  );
  assert.throws(
    () => resolveRegistered('c.ldsp', ['a0', '512(sp)'], address),
    /c\.ldsp offset must be within 0\.\.504/
  );
  assert.throws(
    () => resolveRegistered('c.fldsp', ['a0', '8(a0)'], address),
    /c\.fldsp requires sp as base register/
  );
  assert.throws(
    () => resolveRegistered('c.fsdsp', ['a0', '12(sp)'], address),
    /offset 12 is not encodable: must be a multiple of 8/
  );
  assert.throws(
    () => resolveRegistered('c.fsdsp', ['a0', '8(a0)'], address),
    /c\.fsdsp requires sp as base register/
  );
  assert.throws(
    () => resolveRegistered('c.sdsp', ['a0', '8'], address),
    /requires an offset\(sp\) operand/
  );
});

test('c.addi16sp resolves the bare nzimm in the scattered CI fields', () => {
  const natural: SourceSignature = ['number'];
  const raw: SourceSignature = ['number', 'number'];
  assert.deepEqual(resolveRegistered('c.addi16sp', ['16'], natural), [0, 16]);
  assert.deepEqual(resolveRegistered('c.addi16sp', ['-16'], natural), [1, 31]);
  assert.deepEqual(resolveRegistered('c.addi16sp', ['496'], natural), [0, 31]);
  assert.deepEqual(resolveRegistered('c.addi16sp', ['-512'], natural), [1, 0]);
  assert.deepEqual(resolveRegistered('c.addi16sp', ['1', '31'], raw), [1, 31]);
});

test('c.addi16sp rejects zero, misaligned, and out-of-range adjustments', () => {
  const natural: SourceSignature = ['number'];
  assert.throws(
    () => resolveRegistered('c.addi16sp', ['0'], natural),
    /immediate 0 is not encodable: c\.addi16sp requires a nonzero adjustment/
  );
  assert.throws(
    () => resolveRegistered('c.addi16sp', ['8'], natural),
    /immediate 8 is misaligned: bits 0\.\.3 must be zero/
  );
  assert.throws(
    () => resolveRegistered('c.addi16sp', ['512'], natural),
    /c\.addi16sp must be within -512\.\.496/
  );
  assert.throws(
    () => resolveRegistered('c.addi16sp', ['-528'], natural),
    /c\.addi16sp must be within -512\.\.496/
  );
  assert.throws(
    () => resolveRegistered('c.addi16sp', ['16(sp)'], natural),
    /c\.addi16sp takes a bare immediate, not offset\(base\)/
  );
});

test('c.beqz and c.bnez resolve relative offsets in the scattered CB fields', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.deepEqual(resolveRegistered('c.beqz', ['a0', '2'], address), [10, 2, 0]);
  assert.deepEqual(resolveRegistered('c.beqz', ['a0', '-2'], address), [10, 31, 7]);
  assert.deepEqual(resolveRegistered('c.beqz', ['a0', '254'], address), [10, 31, 3]);
  assert.deepEqual(resolveRegistered('c.beqz', ['a0', '-256'], address), [10, 0, 4]);
  assert.deepEqual(resolveRegistered('c.bnez', ['a0', '2'], address), [10, 2, 0]);
});

test('compressed conditional branches reject misaligned and out-of-range offsets', () => {
  const address: SourceSignature = ['register', 'address'];
  assert.throws(
    () => resolveRegistered('c.beqz', ['a0', '3'], address),
    /offset 3 is not encodable: must be a multiple of 2/
  );
  assert.throws(
    () => resolveRegistered('c.beqz', ['a0', '256'], address),
    /c\.beqz offset must be within -256\.\.254/
  );
  assert.throws(
    () => resolveRegistered('c.beqz', ['a0', '-258'], address),
    /c\.beqz offset must be within -256\.\.254/
  );
  assert.throws(
    () => resolveRegistered('c.bnez', ['a0', '256'], address),
    /c\.bnez offset must be within -256\.\.254/
  );
  assert.throws(
    () => resolveRegistered('c.beqz', ['a0', '4(sp)'], address),
    /c\.beqz takes a bare target, not offset\(base\)/
  );
});

// ── wide 64-bit immediates ──

test('li resolves 64-bit immediates as exact 32-bit halves', () => {
  // A `number` round trip would round 0x7fffffffffffffff up to 2^63.
  assert.deepEqual(
    resolveRegistered('li', ['x1', '0x7fffffffffffffff']),
    [1, 0x7fffffff, 0xffffffff]
  );
  assert.deepEqual(
    resolveRegistered('li', ['x1', '0xffffffffffffffff']),
    [1, 0xffffffff, 0xffffffff]
  );
  assert.deepEqual(resolveRegistered('li', ['x1', '-1']), [1, 0xffffffff, 0xffffffff]);
  assert.deepEqual(resolveRegistered('li', ['x1', '0x20000000000001']), [1, 0x200000, 1]);
});

test('wideNumber rejects fields wider than 32 bits', () => {
  // A wider slice would not survive the trip back into a JavaScript number.
  const wideSig: InstructionSignature = {
    sourceSignature: ['number'],
    encoderSignature: [{ type: 'wideNumber', sourceOperand: 0, bits: [0, 63] }],
  };
  assert.throws(
    () => resolveOperands(['1'], wideSig, noContext),
    /internal metadata error: test declares a 64-bit wideNumber field/
  );
});

test('resolveNumber folds a constant relocation operator', () => {
  // %hi(x) = (x + 0x800) >> 12, %lo(x) = x & 0xfff.
  assert.equal(resolveOperands(['%hi(0x1234)'], numSig, noContext)[0], 1);
  assert.equal(resolveOperands(['%lo(0x1234)'], numSig, noContext)[0], 0x234);
  assert.equal(resolveOperands(['%lo(-1)'], numSig, noContext)[0], 0xfff);
});
