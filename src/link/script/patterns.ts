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

// GNU ld input-section wildcard matching: '*' matches any sequence, '?' any
// single character, every other character is literal.  Matching is against
// the whole section name, so '.text.*' matches '.text.startup' but not '.text'.

/**
 * Whether a section name matches one linker-script input-section pattern.
 *
 * @param pattern - Pattern from `*(pattern)` in a SECTIONS block.
 * @param name - Input section name.
 * @returns True when the whole name matches the pattern.
 */
export const matchesSectionPattern = (pattern: string, name: string): boolean => {
  let patternIndex = 0;
  let nameIndex = 0;
  let starIndex = -1;
  let starMatch = 0;
  while (nameIndex < name.length) {
    const ch = pattern[patternIndex];
    if (ch === '*') {
      starIndex = patternIndex;
      starMatch = nameIndex;
      patternIndex++;
    } else if (ch === '?' || ch === name[nameIndex]) {
      patternIndex++;
      nameIndex++;
    } else if (starIndex >= 0) {
      patternIndex = starIndex + 1;
      starMatch++;
      nameIndex = starMatch;
    } else {
      return false;
    }
  }
  while (pattern[patternIndex] === '*') patternIndex++;
  return patternIndex === pattern.length;
};
