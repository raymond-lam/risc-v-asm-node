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

import { collectSectionAddresses, placeSections } from '#link/placement';
import type { InputObject, InputSection } from '#link/elf';

/** Create a content section with the requested size and alignment. */
const makeSection = (name: string, size: bigint, alignment = 1n): InputSection => ({
  name,
  type: 1,
  flags: 0n,
  alignment,
  data: new Uint8Array(Number(size)),
  size,
  relocations: [],
});

/** Create an input object containing the supplied sections. */
const makeObject = (name: string, sections: readonly InputSection[]): InputObject => ({
  name,
  sections,
  symbols: [],
  flags: 0,
});

test('placeSections merges conventional sections and aligns every input', () => {
  const objects = [
    makeObject('a.o', [
      makeSection('.data', 3n, 8n),
      makeSection('.text', 5n, 4n),
      makeSection('.rodata', 2n, 16n),
      makeSection('.bss', 7n, 4n),
    ]),
    makeObject('b.o', [
      makeSection('.text', 3n, 8n),
      makeSection('.rodata', 1n, 4n),
      makeSection('.data', 5n, 16n),
      makeSection('.bss', 1n, 8n),
    ]),
  ];

  const placements = placeSections(objects, 0x1000n);

  assert.deepEqual(placements, [
    {
      outputName: '.text',
      address: 0x1000n,
      alignment: 8n,
      size: 11n,
      flags: 6n,
      noBits: false,
      inputs: [
        { objectName: 'a.o', sectionName: '.text', offset: 0n },
        { objectName: 'b.o', sectionName: '.text', offset: 8n },
      ],
    },
    {
      outputName: '.rodata',
      address: 0x1010n,
      alignment: 16n,
      size: 5n,
      flags: 2n,
      noBits: false,
      inputs: [
        { objectName: 'a.o', sectionName: '.rodata', offset: 0n },
        { objectName: 'b.o', sectionName: '.rodata', offset: 4n },
      ],
    },
    {
      outputName: '.data',
      address: 0x1020n,
      alignment: 16n,
      size: 21n,
      flags: 3n,
      noBits: false,
      inputs: [
        { objectName: 'a.o', sectionName: '.data', offset: 0n },
        { objectName: 'b.o', sectionName: '.data', offset: 16n },
      ],
    },
    {
      outputName: '.bss',
      address: 0x1038n,
      alignment: 8n,
      size: 9n,
      flags: 3n,
      noBits: true,
      inputs: [
        { objectName: 'a.o', sectionName: '.bss', offset: 0n },
        { objectName: 'b.o', sectionName: '.bss', offset: 8n },
      ],
    },
  ]);
});

test('placeSections places custom sections in first-appearance order after dataStart', () => {
  const objects = [
    makeObject('a.o', [
      makeSection('.custom', 3n, 2n),
      makeSection('.text', 4n, 4n),
      makeSection('.data', 2n, 4n),
    ]),
    makeObject('b.o', [makeSection('.other', 5n, 8n), makeSection('.custom', 1n, 4n)]),
  ];

  const placements = placeSections(objects, 0x1000n, { dataStart: 0x2000n });

  assert.deepEqual(
    placements.map(({ outputName, address, size }) => ({ outputName, address, size })),
    [
      { outputName: '.text', address: 0x1000n, size: 4n },
      { outputName: '.data', address: 0x2000n, size: 2n },
      { outputName: '.custom', address: 0x2004n, size: 5n },
      { outputName: '.other', address: 0x2010n, size: 5n },
    ]
  );
  assert.deepEqual(placements[2]?.inputs, [
    { objectName: 'a.o', sectionName: '.custom', offset: 0n },
    { objectName: 'b.o', sectionName: '.custom', offset: 4n },
  ]);
});

test('placeSections reserves the declared size of a NOBITS bss section', () => {
  const bss: InputSection = { ...makeSection('.bss', 0x20n, 16n), data: new Uint8Array() };
  const placements = placeSections([makeObject('bss.o', [bss])], 0x1000n);

  assert.deepEqual(placements, [
    {
      outputName: '.bss',
      address: 0x1000n,
      alignment: 16n,
      size: 0x20n,
      flags: 3n,
      noBits: true,
      inputs: [{ objectName: 'bss.o', sectionName: '.bss', offset: 0n }],
    },
  ]);
});

test('placeSections preserves base addresses above 2^53', () => {
  const objects = [makeObject('high.o', [makeSection('.text', 4n, 4n)])];
  const placements = placeSections(objects, 0x20_0000_0000_0000n);
  assert.equal(placements[0]?.address, 0x20_0000_0000_0000n);
});

test('placeSections returns no placements for objects without content sections', () => {
  assert.deepEqual(placeSections([makeObject('empty.o', [])], 0x1000n), []);
});

test('placeSections honors script output order, addresses, and NOLOAD', () => {
  const objects = [makeObject('a.o', [makeSection('.text', 4n, 4n), makeSection('.data', 8n, 8n)])];
  const placements = placeSections(objects, 0x1000n, {
    script: {
      entry: '_start',
      regions: [],
      sections: [
        { name: '.data', noLoad: true, region: null, patterns: ['.data'], address: 0x9000n },
        { name: '.text', noLoad: false, region: null, patterns: ['.text'], address: null },
      ],
    },
  });

  assert.deepEqual(
    placements.map(({ outputName, address, noBits }) => ({ outputName, address, noBits })),
    [
      { outputName: '.data', address: 0x9000n, noBits: true },
      { outputName: '.text', address: 0x9008n, noBits: false },
    ]
  );
});

test('placeSections assigns MEMORY region origins and validates capacity', () => {
  const objects = [
    makeObject('a.o', [makeSection('.text', 0x20n, 4n), makeSection('.data', 0x10n, 8n)]),
  ];
  const script = {
    entry: '_start',
    regions: [
      { name: 'ROM', flags: 'rx', origin: 0x10000n, length: 0x1000n },
      { name: 'RAM', flags: 'rw', origin: 0x20000n, length: 0x1000n },
    ],
    sections: [
      { name: '.text', noLoad: false, region: 'ROM', patterns: ['.text'], address: null },
      { name: '.data', noLoad: false, region: 'RAM', patterns: ['.data'], address: null },
    ],
  };

  const placements = placeSections(objects, 0x1000n, { script });
  assert.deepEqual(
    placements.map(({ outputName, address, flags }) => ({ outputName, address, flags })),
    [
      { outputName: '.text', address: 0x10000n, flags: 6n },
      { outputName: '.data', address: 0x20000n, flags: 3n },
    ]
  );

  const overflowing = {
    ...script,
    regions: [{ name: 'ROM', flags: 'rx', origin: 0x10000n, length: 0x10n }],
    sections: [script.sections[0]!],
  };
  assert.throws(() => placeSections(objects, 0x1000n, { script: overflowing }), /overflows region/);
});

test('placeSections matches wildcard patterns and appends orphans', () => {
  const objects = [
    makeObject('a.o', [
      makeSection('.text.startup', 4n, 4n),
      makeSection('.text', 4n, 4n),
      makeSection('.custom', 2n, 1n),
    ]),
  ];
  const placements = placeSections(objects, 0x1000n, {
    script: {
      entry: '_start',
      regions: [],
      sections: [
        {
          name: '.text',
          noLoad: false,
          region: null,
          patterns: ['.text', '.text.*'],
          address: null,
        },
      ],
    },
  });

  assert.deepEqual(
    placements.map(({ outputName, address }) => ({ outputName, address })),
    [
      { outputName: '.text', address: 0x1000n },
      { outputName: '.custom', address: 0x1008n },
    ]
  );
  assert.deepEqual(
    placements[0]?.inputs.map((input) => input.sectionName),
    ['.text.startup', '.text']
  );
});

test('placeSections rejects unknown regions and duplicate output sections', () => {
  const objects = [makeObject('a.o', [makeSection('.text', 4n, 4n)])];
  assert.throws(
    () =>
      placeSections(objects, 0x1000n, {
        script: {
          entry: '_start',
          regions: [],
          sections: [
            { name: '.text', noLoad: false, region: 'ROM', patterns: ['.text'], address: null },
          ],
        },
      }),
    /unknown region "ROM"/
  );
  assert.throws(
    () =>
      placeSections(objects, 0x1000n, {
        script: {
          entry: '_start',
          regions: [],
          sections: [
            { name: '.text', noLoad: false, region: null, patterns: ['.text'], address: null },
            { name: '.text', noLoad: false, region: null, patterns: ['.text'], address: null },
          ],
        },
      }),
    /more than once/
  );
});

test('placeSections keeps mixed PROGBITS and NOBITS outputs initialized', () => {
  const objects = [
    makeObject('a.o', [makeSection('.data', 4n, 4n), { ...makeSection('.bss', 8n, 4n), type: 8 }]),
  ];
  const placements = placeSections(objects, 0x1000n, {
    script: {
      entry: '_start',
      regions: [],
      sections: [
        {
          name: '.data',
          noLoad: false,
          region: null,
          patterns: ['.data', '.bss'],
          address: null,
        },
      ],
    },
  });
  assert.equal(placements[0]?.noBits, false);
  assert.equal(placements[0]?.size, 12n);
});

test('collectSectionAddresses maps each input section to its final address', () => {
  const objects = [
    makeObject('a.o', [makeSection('.text', 4n, 4n), makeSection('.data', 8n, 8n)]),
    makeObject('b.o', [makeSection('.text', 4n, 4n)]),
  ];
  const placements = placeSections(objects, 0x1000n, { dataStart: 0x2000n });
  const addresses = collectSectionAddresses(placements);

  assert.equal(addresses.get('a.o')?.get('.text'), 0x1000n);
  assert.equal(addresses.get('b.o')?.get('.text'), 0x1004n);
  assert.equal(addresses.get('a.o')?.get('.data'), 0x2000n);
});

test('placeSections advances the fallback cursor past explicit addresses', () => {
  const objects = [
    makeObject('a.o', [makeSection('.text', 4n, 4n), makeSection('.custom', 4n, 4n)]),
  ];
  const placements = placeSections(objects, 0x1000n, {
    script: {
      entry: '_start',
      regions: [],
      sections: [
        { name: '.text', noLoad: false, region: null, patterns: ['.text'], address: 0x9000n },
      ],
    },
  });
  assert.equal(placements[0]?.address, 0x9000n);
  const orphan = placements[1];
  assert.equal(orphan?.outputName, '.custom');
  assert.ok(orphan !== undefined && orphan.address >= 0x9004n, 'orphan must not overlap .text');
});
