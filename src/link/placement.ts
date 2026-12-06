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

import type { InputObject, InputSection } from '#link/elf';
import { matchesSectionPattern } from '#link/script';
import type { LinkerScript, MemoryRegion, OutputSectionDef } from '#link/script';
import { SHF_ALLOC, SHF_EXECINSTR, SHF_WRITE } from '#elf';
import { alignUpBigInt } from '#utils/align';

/** Placement of one input section in the output. */
export type SectionPlacement = Readonly<{
  /** Output section name. */
  outputName: string;
  /** Virtual memory address of this output section. */
  address: bigint;
  /** Alignment of this output section. */
  alignment: bigint;
  /** Total size of this output section. */
  size: bigint;
  /** Effective SHF_* flags of this output section. */
  flags: bigint;
  /** Whether this output section is SHT_NOBITS (occupies no file space). */
  noBits: boolean;
  /** Input sections merged into this output section, with their offsets. */
  inputs: readonly Readonly<{
    objectName: string;
    sectionName: string;
    offset: bigint;
  }>[];
}>;

/** An input section awaiting its output offset. */
type PendingInput = Readonly<{
  objectName: string;
  sectionName: string;
  alignment: bigint;
  size: bigint;
}>;

/** All same-named input sections awaiting placement. */
type PendingSection = Readonly<{
  alignment: bigint;
  inputs: readonly PendingInput[];
}>;

const CONVENTIONAL_ORDER = ['.text', '.rodata', '.data', '.bss'] as const;
const CONVENTIONAL_NAMES: ReadonlySet<string> = new Set(CONVENTIONAL_ORDER);

/**
 * Provide conventional flags when neither a region nor the inputs specify any.
 * Custom sections default to allocated read-only data; `.data` and `.bss` are
 * writable, while `.text` is executable.
 */
const defaultSectionFlags = (name: string): bigint => {
  let flags = BigInt(SHF_ALLOC);
  if (name === '.data' || name === '.bss') flags |= BigInt(SHF_WRITE);
  if (name === '.text') flags |= BigInt(SHF_EXECINSTR);
  return flags;
};

/**
 * Translate a MEMORY region's r/w/x permission letters into SHF_* flags.
 * `r` denotes an allocated section rather than a separate ELF read flag.
 * An empty permission set returns zero so the caller can inherit input flags.
 */
const regionFlags = (region: MemoryRegion): bigint => {
  let flags = 0n;
  if (region.flags.includes('r')) flags |= BigInt(SHF_ALLOC);
  if (region.flags.includes('w')) flags |= BigInt(SHF_WRITE);
  if (region.flags.includes('x')) flags |= BigInt(SHF_EXECINSTR);
  return flags;
};

/**
 * Whether an input section is SHT_NOBITS. Its declared size still occupies
 * virtual memory, but the decoder supplies no file bytes for it.
 */
const sectionIsNoBits = (section: InputSection): boolean => section.type === 8; // SHT_NOBITS

/**
 * Flatten all object sections while preserving object and section discovery
 * order. Keeping the object name alongside each section lets later stages
 * construct relocations and diagnostics after same-named sections are merged.
 */
const collectInputSections = (
  objects: readonly InputObject[]
): { objectName: string; section: InputSection }[] =>
  objects.flatMap((object) =>
    object.sections.map((section) => ({ objectName: object.name, section }))
  );

/**
 * Lay out selected input sections consecutively within one output section.
 * Each input starts at its own required alignment; the output inherits the
 * strictest input alignment, and alignment padding contributes to its size.
 *
 * @returns Input offsets, the merged byte size, and the output alignment.
 */
const layoutInputSections = (
  selectedSections: readonly { objectName: string; section: InputSection }[]
): { inputs: SectionPlacement['inputs']; size: bigint; alignment: bigint } => {
  let offset = 0n;
  let alignment = 1n;
  const inputs: { objectName: string; sectionName: string; offset: bigint }[] = [];
  for (const { objectName, section } of selectedSections) {
    const inputAlignment = section.alignment > 1n ? section.alignment : 1n;
    if (inputAlignment > alignment) alignment = inputAlignment;
    // Padding belongs to the output section even though it belongs to no input.
    offset = alignUpBigInt(offset, inputAlignment);
    inputs.push({ objectName, sectionName: section.name, offset });
    offset += section.size;
  }
  return { inputs, size: offset, alignment };
};

/**
 * Determine effective output flags. Non-empty region permissions override all
 * input flags; otherwise the inputs' flags are combined. Conventional defaults
 * apply only when neither source supplies any flags.
 */
const outputFlags = (
  region: MemoryRegion | undefined,
  selectedSections: readonly { section: InputSection }[],
  name: string
): bigint => {
  if (region !== undefined) {
    const flags = regionFlags(region);
    if (flags !== 0n) return flags;
  }
  let flags = 0n;
  for (const { section } of selectedSections) flags |= section.flags;
  return flags !== 0n ? flags : defaultSectionFlags(name);
};

/**
 * Whether the output section occupies no file space.  A NOLOAD output is
 * always NOBITS.  Otherwise the output is NOBITS only when every merged input
 * is NOBITS; mixing PROGBITS and NOBITS inputs keeps the initialized bytes and
 * zero-fills the NOBITS portion rather than silently dropping it.
 */
const outputNoBits = (
  definition: OutputSectionDef | undefined,
  selectedSections: readonly { section: InputSection }[]
): boolean =>
  definition?.noLoad === true ||
  (selectedSections.length > 0 &&
    selectedSections.every(({ section }) => sectionIsNoBits(section)));

/**
 * Choose an address by precedence: explicit script address, MEMORY-region
 * cursor, then the shared fallback cursor. Every choice honors alignment.
 * Region capacity is checked even for explicit addresses, and the region
 * cursor advances only after that check succeeds.
 */
const resolveOutputAddress = (
  outputName: string,
  definition: OutputSectionDef | undefined,
  region: MemoryRegion | undefined,
  cursors: Map<string, bigint>,
  fallbackCursor: bigint,
  inputLayout: ReturnType<typeof layoutInputSections>
): bigint => {
  let address: bigint;
  if (definition?.address !== null && definition?.address !== undefined) {
    address = definition.address;
    if (address % inputLayout.alignment !== 0n) {
      throw new Error(
        `Linker script output section "${outputName}" address ${address} ` +
          `is not aligned to ${inputLayout.alignment}`
      );
    }
  } else if (region !== undefined) {
    const cursor = cursors.get(region.name) ?? region.origin;
    address = alignUpBigInt(cursor, inputLayout.alignment);
  } else {
    address = alignUpBigInt(fallbackCursor, inputLayout.alignment);
  }

  // An explicit address may still name a region, so capacity is always checked.
  if (region !== undefined && address + inputLayout.size > region.origin + region.length) {
    throw new Error(
      `Linker script output section "${outputName}" overflows region "${region.name}" ` +
        `(origin ${region.origin}, length ${region.length})`
    );
  }

  if (region !== undefined) cursors.set(region.name, address + inputLayout.size);
  return address;
};

/**
 * Lay out one script-selected group as an output section and assign its VMA.
 * Unknown region references are rejected before any address is allocated.
 * The returned cursor is the section end; the caller applies a high-water mark
 * across outputs because explicit and region addresses need not be monotonic.
 */
const placeOutputSection = (
  outputName: string,
  selectedSections: readonly { objectName: string; section: InputSection }[],
  definition: OutputSectionDef | undefined,
  regions: ReadonlyMap<string, MemoryRegion>,
  cursors: Map<string, bigint>,
  fallbackCursor: bigint
): { placement: SectionPlacement; fallbackCursor: bigint } => {
  const inputLayout = layoutInputSections(selectedSections);
  const regionName = definition?.region ?? null;
  const region = regionName === null ? undefined : regions.get(regionName);
  if (regionName !== null && region === undefined) {
    throw new Error(
      `Linker script output section "${outputName}" names unknown region "${regionName}"`
    );
  }

  const address = resolveOutputAddress(
    outputName,
    definition,
    region,
    cursors,
    fallbackCursor,
    inputLayout
  );

  return {
    placement: {
      outputName,
      address,
      alignment: inputLayout.alignment,
      size: inputLayout.size,
      flags: outputFlags(region, selectedSections, outputName),
      noBits: outputNoBits(definition, selectedSections),
      inputs: inputLayout.inputs,
    },
    fallbackCursor: address + inputLayout.size,
  };
};

/**
 * Place sections without a linker script. Same-named inputs are merged in
 * discovery order, conventional outputs come first, and custom outputs retain
 * first-appearance order. `dataStart` overrides only the `.data` origin;
 * subsequent outputs continue from the resulting cursor.
 */
const placeConventional = (
  objects: readonly InputObject[],
  textStart: bigint,
  dataStart?: bigint
): readonly SectionPlacement[] => {
  // The map accumulates same-named inputs; customNames separately preserves
  // the order in which non-conventional output names first appeared.
  const sections = new Map<string, PendingSection>();
  const customNames: string[] = [];

  for (const { objectName, section } of collectInputSections(objects)) {
    const input: PendingInput = {
      objectName,
      sectionName: section.name,
      alignment: section.alignment > 1n ? section.alignment : 1n,
      size: section.size,
    };
    const existing = sections.get(section.name);
    if (existing === undefined) {
      sections.set(section.name, { alignment: input.alignment, inputs: [input] });
      if (!CONVENTIONAL_NAMES.has(section.name)) customNames.push(section.name);
    } else {
      sections.set(section.name, {
        alignment: existing.alignment > input.alignment ? existing.alignment : input.alignment,
        inputs: [...existing.inputs, input],
      });
    }
  }

  const outputNames = [...CONVENTIONAL_ORDER.filter((name) => sections.has(name)), ...customNames];
  const placements: SectionPlacement[] = [];
  let cursor = textStart;

  for (const outputName of outputNames) {
    const pending = sections.get(outputName)!;
    if (outputName === '.data' && dataStart !== undefined) cursor = dataStart;

    const address = alignUpBigInt(cursor, pending.alignment);
    const inputs: { objectName: string; sectionName: string; offset: bigint }[] = [];
    let offset = 0n;
    for (const input of pending.inputs) {
      offset = alignUpBigInt(offset, input.alignment);
      inputs.push({ objectName: input.objectName, sectionName: input.sectionName, offset });
      offset += input.size;
    }

    placements.push({
      outputName,
      address,
      alignment: pending.alignment,
      size: offset,
      flags: defaultSectionFlags(outputName),
      noBits: outputName === '.bss' || outputName.startsWith('.bss.'),
      inputs,
    });
    cursor = address + offset;
  }

  return placements;
};

/** Options controlling section placement. */
type PlaceSectionsOptions = Readonly<{
  /** Optional replacement base address for `.data` (scriptless placement only). */
  dataStart?: bigint;
  /** Parsed linker script; when present, drives section order and addresses. */
  script?: LinkerScript;
}>;

/**
 * Merge input sections by name and assign output virtual memory addresses.
 *
 * Without a script, conventional sections are emitted in `.text`, `.rodata`,
 * `.data`, `.bss` order, followed by custom sections in order of first
 * appearance. Each input section is aligned within its output section, and
 * each output section uses the greatest alignment requested by any of its
 * inputs.
 *
 * With a script, output sections follow SECTIONS order, input sections are
 * selected by the output definition's wildcard patterns, addresses honor
 * explicit overrides and MEMORY regions, and unmatched input sections are
 * appended as orphans.
 *
 * @param objects - Input objects containing the sections to place.
 * @param textStart - Base address from which default placement begins.
 * @param options - Optional data base address and linker script.
 * @returns Output-section placements in memory-layout order.
 */
export const placeSections = (
  objects: readonly InputObject[],
  textStart: bigint,
  options: PlaceSectionsOptions = {}
): readonly SectionPlacement[] => {
  const script = options.script;
  if (script === undefined) return placeConventional(objects, textStart, options.dataStart);

  // Track section identity, not just names: several objects can contribute sections
  // with the same name, and each input may be claimed by only one output definition.
  const inputSections = collectInputSections(objects);
  const used = new Set<InputSection>();
  const regions = new Map<string, MemoryRegion>(
    script.regions.map((region) => [region.name, region])
  );
  // MEMORY regions allocate independently; sections outside a region share the
  // fallback cursor, which begins at the command-line/default text address.
  const cursors = new Map<string, bigint>();
  const placements: SectionPlacement[] = [];
  let fallbackCursor = textStart;
  const outputNames = new Set<string>();

  for (const definition of script.sections) {
    if (outputNames.has(definition.name)) {
      throw new Error(`Linker script defines output section "${definition.name}" more than once`);
    }
    outputNames.add(definition.name);

    // The first matching output definition claims an input section. Filtering
    // the flattened input list preserves object and section discovery order.
    const selectedSections = inputSections.filter(
      ({ section }) =>
        !used.has(section) &&
        definition.patterns.some((pattern) => matchesSectionPattern(pattern, section.name))
    );
    for (const { section } of selectedSections) used.add(section);

    // Resolve the output address as explicit override, then MEMORY region,
    // then fallback; placeOutputSection also aligns and merges the selected inputs.
    const result = placeOutputSection(
      definition.name,
      selectedSections,
      definition,
      regions,
      cursors,
      fallbackCursor
    );
    placements.push(result.placement);
    // Track a high-water mark so explicitly addressed or region-placed output
    // sections never collide with later fallback-placed or orphan sections.
    const end = result.placement.address + result.placement.size;
    if (end > fallbackCursor) fallbackCursor = end;
  }

  // Orphan sections keep the conventional ordering after the script-defined ones.
  const orphanObjects = objects.map((object) => ({
    ...object,
    sections: object.sections.filter((section) => !used.has(section)),
  }));
  const orphans = placeConventional(orphanObjects, fallbackCursor, options.dataStart);
  return [...placements, ...orphans];
};

/**
 * Derive each input section's virtual address from the output placements.
 *
 * @param placements - Output-section placements produced by `placeSections`.
 * @returns Input-section VMAs keyed by object name and section name.
 */
export const collectSectionAddresses = (
  placements: readonly SectionPlacement[]
): ReadonlyMap<string, ReadonlyMap<string, bigint>> => {
  const addresses = new Map<string, Map<string, bigint>>();
  // Symbol values remain input-section-relative, so resolution needs each
  // input's output VMA plus its offset within the merged output section.
  for (const placement of placements) {
    for (const input of placement.inputs) {
      const objectAddresses = addresses.get(input.objectName) ?? new Map<string, bigint>();
      objectAddresses.set(input.sectionName, placement.address + input.offset);
      addresses.set(input.objectName, objectAddresses);
    }
  }
  return addresses;
};
