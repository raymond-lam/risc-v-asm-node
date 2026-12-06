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
 * Serialize a value into a 32-bit little-endian byte sequence.
 * Only the low 32 bits of the input are used.
 *
 * @param value - Numeric value to serialize.
 * @returns A four-byte little-endian `Uint8Array`.
 */
export const bytes32 = (value: number): Uint8Array => {
  const bytes = new Uint8Array(4);
  bytes[0] = value & 0xff;
  bytes[1] = (value >>> 8) & 0xff;
  bytes[2] = (value >>> 16) & 0xff;
  bytes[3] = (value >>> 24) & 0xff;
  return bytes;
};

/**
 * Serialize a value into a 16-bit little-endian byte sequence.
 * Only the low 16 bits of the input are used.
 *
 * @param value - Numeric value to serialize.
 * @returns A two-byte little-endian `Uint8Array`.
 */
export const bytes16 = (value: number): Uint8Array => {
  const bytes = new Uint8Array(2);
  bytes[0] = value & 0xff;
  bytes[1] = (value >>> 8) & 0xff;
  return bytes;
};

/**
 * Serialize a nonnegative value into a 64-bit little-endian byte sequence.
 * JavaScript numbers can represent at most 53-bit integers precisely, so the
 * caller must ensure that the value fits within the safe integer range.
 *
 * @param value - Nonnegative integer to serialize.
 * @returns An eight-byte little-endian `Uint8Array`.
 */
export const bytes64 = (value: number): Uint8Array => {
  // JavaScript's >> operator masks the shift count to 5 bits (32-bit), so
  // value >> 32 would equal value >> 0 for non-negative values.  Use
  // integer division to obtain the upper 32 bits safely.
  const low32 = value & 0xffff_ffff;
  const high32 = Math.floor(value / 0x1_0000_0000) & 0xffff_ffff;
  const bytes = new Uint8Array(8);
  bytes[0] = low32 & 0xff;
  bytes[1] = (low32 >>> 8) & 0xff;
  bytes[2] = (low32 >>> 16) & 0xff;
  bytes[3] = (low32 >>> 24) & 0xff;
  bytes[4] = high32 & 0xff;
  bytes[5] = (high32 >>> 8) & 0xff;
  bytes[6] = (high32 >>> 16) & 0xff;
  bytes[7] = (high32 >>> 24) & 0xff;
  return bytes;
};

/**
 * Convert a byte count to a JavaScript buffer size.
 *
 * @param value - Byte count.
 * @param description - Context used in the error message.
 * @returns The value as a number suitable for a buffer length or index.
 * @throws RangeError when the value cannot be represented exactly as a buffer size.
 */
export const toBufferSize = (value: bigint, description: string): number => {
  const size = Number(value);
  if (size < 0 || !Number.isInteger(size) || BigInt(size) !== value) {
    throw new RangeError(`${description} exceeds buffer size limits`);
  }
  return size;
};

/**
 * Serialize a full 64-bit integer into a little-endian byte sequence.
 *
 * @param value - Integer to serialize; negative values use two's complement.
 * @returns An eight-byte little-endian `Uint8Array`.
 */
export const bytes64BigInt = (value: bigint): Uint8Array => {
  const bits = BigInt.asUintN(64, value);
  const bytes = new Uint8Array(8);
  for (let index = 0; index < 8; index += 1) {
    bytes[index] = Number((bits >> BigInt(index * 8)) & 0xffn);
  }
  return bytes;
};

/**
 * Write an integer into a buffer in little-endian byte order.
 *
 * @param target - Destination buffer.
 * @param offset - Byte offset to write at.
 * @param value - Value to write; negatives are stored two's complement.
 * @param size - Element width in bytes.
 */
export const writeInteger = (
  target: Uint8Array,
  offset: number,
  value: bigint,
  size: number
): void => {
  const width = BigInt(size * 8);
  const bits = value < 0n ? value + (1n << width) : value;
  for (let index = 0; index < size; index += 1) {
    target[offset + index] = Number((bits >> BigInt(index * 8)) & 0xffn);
  }
};

/**
 * Read an unsigned 16-bit little-endian value.
 *
 * @param bytes - Source bytes.
 * @param offset - Offset of the first byte.
 * @returns The decoded value.
 */
export const readUint16 = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);

/**
 * Read an unsigned 32-bit little-endian value.
 *
 * @param bytes - Source bytes.
 * @param offset - Offset of the first byte.
 * @returns The decoded value.
 */
export const readUint32 = (bytes: Uint8Array, offset: number): number =>
  ((bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16) |
    ((bytes[offset + 3] ?? 0) << 24)) >>>
  0;

/**
 * Read an unsigned 64-bit little-endian value without losing integer precision.
 *
 * @param bytes - Source bytes.
 * @param offset - Offset of the first byte.
 * @returns The decoded value.
 */
export const readUint64 = (bytes: Uint8Array, offset: number): bigint => {
  let value = 0n;
  for (let index = offset + 7; index >= offset; index -= 1) {
    value = (value << 8n) | BigInt(bytes[index] ?? 0);
  }
  return value;
};

/**
 * Read a signed 64-bit little-endian two's-complement value.
 *
 * @param bytes - Source bytes.
 * @param offset - Offset of the first byte.
 * @returns The decoded value.
 */
export const readInt64 = (bytes: Uint8Array, offset: number): bigint =>
  BigInt.asIntN(64, readUint64(bytes, offset));
