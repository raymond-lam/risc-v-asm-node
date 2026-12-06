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

import { parseLinkerScript } from '#link/script';

test('parseLinkerScript parses a complete linker script', () => {
  const script = parseLinkerScript(`
    ENTRY(_start)
    MEMORY {
      ROM (rx) : ORIGIN = 0x10000, LENGTH = 64K
      RAM (rw) : ORIGIN = 0x20000, LENGTH = 128K;
    }
    SECTIONS {
      .text : { *(.text) *(.text.*) } > ROM
      .rodata : { *(.rodata) *(.rodata.*) } > ROM
      .data : { *(.data) *(.data.*) } > RAM
      .bss (NOLOAD) : { *(.bss) *(.bss.*) *(COMMON) } > RAM
    }
  `);

  assert.deepEqual(script, {
    entry: '_start',
    regions: [
      { name: 'ROM', flags: 'rx', origin: 0x10000n, length: 64n * 1024n },
      { name: 'RAM', flags: 'rw', origin: 0x20000n, length: 128n * 1024n },
    ],
    sections: [
      {
        name: '.text',
        noLoad: false,
        region: 'ROM',
        patterns: ['.text', '.text.*'],
        address: null,
      },
      {
        name: '.rodata',
        noLoad: false,
        region: 'ROM',
        patterns: ['.rodata', '.rodata.*'],
        address: null,
      },
      {
        name: '.data',
        noLoad: false,
        region: 'RAM',
        patterns: ['.data', '.data.*'],
        address: null,
      },
      {
        name: '.bss',
        noLoad: true,
        region: 'RAM',
        patterns: ['.bss', '.bss.*', 'COMMON'],
        address: null,
      },
    ],
  });
});

test('parseLinkerScript accepts decimal, hexadecimal, and K/M/G number suffixes', () => {
  const script = parseLinkerScript(`
    MEMORY {
      DECIMAL () : ORIGIN = 4096, LENGTH = 8192
      KIBIBYTES (r) : ORIGIN = 16K, LENGTH = 64K
      MEBIBYTES (w) : ORIGIN = 0X20M, LENGTH = 2M
      GIBIBYTES (x) : ORIGIN = 1G, LENGTH = 0x2G
    }
  `);

  assert.deepEqual(script.regions, [
    { name: 'DECIMAL', flags: '', origin: 4096n, length: 8192n },
    { name: 'KIBIBYTES', flags: 'r', origin: 16n * 1024n, length: 64n * 1024n },
    {
      name: 'MEBIBYTES',
      flags: 'w',
      origin: 0x20n * 1024n ** 2n,
      length: 2n * 1024n ** 2n,
    },
    {
      name: 'GIBIBYTES',
      flags: 'x',
      origin: 1024n ** 3n,
      length: 2n * 1024n ** 3n,
    },
  ]);
});

test('parseLinkerScript reads NOLOAD, address overrides, and wildcard patterns', () => {
  const script = parseLinkerScript(`
    SECTIONS {
      .data (NOLOAD) 0x18000 : {
        *(.data);
        *(.data.*);
        *(COMMON);
      } > RAM;
      .orphan 32K : { *(.wildcard?) }
    }
  `);

  assert.deepEqual(script.sections, [
    {
      name: '.data',
      noLoad: true,
      region: 'RAM',
      patterns: ['.data', '.data.*', 'COMMON'],
      address: 0x18000n,
    },
    {
      name: '.orphan',
      noLoad: false,
      region: null,
      patterns: ['.wildcard?'],
      address: 32n * 1024n,
    },
  ]);
});

test('parseLinkerScript skips line and block comments between tokens', () => {
  const script = parseLinkerScript(`
    /* entry point */ ENTRY/* name */(reset) // line comment
    MEMORY {
      // Executable read-only memory.
      ROM (rx) : /* origin */ ORIGIN = 0x1000, LENGTH = 4K /* size */
    }
    /* first */ /* second */
    SECTIONS { .text : { *(.text) } > ROM } // done
  `);

  assert.equal(script.entry, 'reset');
  assert.deepEqual(script.regions, [{ name: 'ROM', flags: 'rx', origin: 0x1000n, length: 4096n }]);
  assert.deepEqual(script.sections[0]?.patterns, ['.text']);
});

test('parseLinkerScript uses the default entry when ENTRY is omitted', () => {
  assert.deepEqual(parseLinkerScript('SECTIONS { .text : { *(.text) } }'), {
    entry: '_start',
    regions: [],
    sections: [
      {
        name: '.text',
        noLoad: false,
        region: null,
        patterns: ['.text'],
        address: null,
      },
    ],
  });
});

test('parseLinkerScript rejects malformed input', () => {
  assert.throws(() => parseLinkerScript('ENTRY('), /Invalid linker script at 1:7/);
  assert.throws(
    () => parseLinkerScript('MEMORY { ROM (rx) : ORIGIN = 0, LENGTH = nope }'),
    /Invalid linker script/
  );
  assert.throws(() => parseLinkerScript('/* unterminated'), /Invalid linker script/);
});
