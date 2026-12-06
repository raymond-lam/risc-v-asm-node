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
 * Round a byte value up to an arbitrary alignment boundary.
 *
 * @param value - Value to align.
 * @param alignment - Required alignment; zero and one impose no alignment.
 * @returns The smallest aligned value greater than or equal to `value`.
 */
export const alignUp = (value: number, alignment: number): number =>
  alignment <= 1 ? value : Math.ceil(value / alignment) * alignment;

/**
 * Round a 64-bit value up to an arbitrary alignment boundary.
 *
 * @param value - Value to align.
 * @param alignment - Required alignment; zero and one impose no alignment.
 * @returns The smallest aligned value greater than or equal to `value`.
 */
export const alignUpBigInt = (value: bigint, alignment: bigint): bigint =>
  alignment <= 1n ? value : ((value + alignment - 1n) / alignment) * alignment;
