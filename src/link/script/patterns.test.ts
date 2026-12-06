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

import assert from 'node:assert/strict';
import test from 'node:test';

import { matchesSectionPattern } from '#link/script';

test('matchesSectionPattern matches exact names', () => {
  assert.ok(matchesSectionPattern('.text', '.text'));
  assert.ok(!matchesSectionPattern('.text', '.text.startup'));
  assert.ok(!matchesSectionPattern('.text', '.rodata'));
  assert.ok(!matchesSectionPattern('.text', ''));
});

test('matchesSectionPattern matches star wildcards', () => {
  assert.ok(matchesSectionPattern('.text.*', '.text.startup'));
  assert.ok(matchesSectionPattern('.text.*', '.text.a.b'));
  assert.ok(!matchesSectionPattern('.text.*', '.text'));
  assert.ok(matchesSectionPattern('*', '.anything'));
  assert.ok(matchesSectionPattern('.t*t', '.text'));
  assert.ok(matchesSectionPattern('.t*t', '.tt'));
});

test('matchesSectionPattern matches question wildcards', () => {
  assert.ok(matchesSectionPattern('.text?', '.text1'));
  assert.ok(!matchesSectionPattern('.text?', '.text'));
  assert.ok(!matchesSectionPattern('.text?', '.text12'));
  assert.ok(matchesSectionPattern('.sect?', '.sect1'));
});

test('matchesSectionPattern treats regex-special characters literally', () => {
  assert.ok(matchesSectionPattern('.text+', '.text+'));
  assert.ok(!matchesSectionPattern('.text+', '.text'));
  assert.ok(matchesSectionPattern('.sec$', '.sec$'));
  assert.ok(matchesSectionPattern('.a/b-c', '.a/b-c'));
});
