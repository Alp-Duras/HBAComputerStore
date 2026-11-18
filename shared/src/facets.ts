import type { CategorySlug } from './catalog';

/**
 * Facet registry (API.md "Facet registry"). The backend maps keys to SQL through this table and
 * the frontend uses it for labels and controls. Keys are stable slugs, never raw spec names.
 */
export type FacetKind = 'multi' | 'range';
export type FacetDirection = 'higher' | 'lower' | null;

export interface FacetDefinition {
  key: string;
  label: string;
  kind: FacetKind;
  /** Spec name in product_specs, or null for derived facets stored in product_facets. */
  specName: string | null;
  unit: string | null;
  better: FacetDirection;
  /** Multiplier from the stored value to the UI value (Cache: stored GB, shown as MB). */
  displayFactor?: number;
  /** Fixed display order for ordinal values (power-supply efficiency). */
  valueOrder?: readonly string[];
  /** Short explanation shown under the control (DQ-10). */
  note?: string;
}

const COLOR: Omit<FacetDefinition, 'key'> = {
  label: 'Color',
  kind: 'multi',
  specName: 'Color',
  unit: null,
  better: null,
};

export const FACET_REGISTRY: Record<CategorySlug, readonly FacetDefinition[]> = {
  cpu: [
    {
      key: 'core-count',
      label: 'Core count',
      kind: 'range',
      specName: 'Core Count',
      unit: 'cores',
      better: 'higher',
    },
    {
      key: 'base-clock',
      label: 'Base clock',
      kind: 'range',
      specName: 'Performance Core Clock',
      unit: 'GHz',
      better: 'higher',
    },
    {
      key: 'boost-clock',
      label: 'Boost clock',
      kind: 'range',
      specName: 'Performance Core Boost Clock',
      unit: 'GHz',
      better: 'higher',
    },
    { key: 'tdp', label: 'TDP', kind: 'range', specName: 'TDP', unit: 'W', better: 'lower' },
    {
      key: 'microarchitecture',
      label: 'Microarchitecture',
      kind: 'multi',
      specName: 'Microarchitecture',
      unit: null,
      better: null,
    },
    {
      key: 'integrated-graphics',
      label: 'Integrated graphics',
      kind: 'multi',
      specName: 'Integrated Graphics',
      unit: null,
      better: null,
    },
  ],
  'cpu-cooler': [
    {
      key: 'radiator-size',
      label: 'Radiator size',
      kind: 'multi',
      specName: 'Radiator Size',
      unit: 'mm',
      better: null,
    },
    {
      key: 'fan-rpm',
      label: 'Fan RPM',
      kind: 'range',
      specName: 'Fan RPM',
      unit: 'RPM',
      better: null,
      note: 'Ranges are filtered by their maximum RPM.',
    },
    {
      key: 'noise-level',
      label: 'Max noise level',
      kind: 'range',
      specName: 'Noise Level',
      unit: 'dB',
      better: 'lower',
      note: 'Ranges are filtered by their maximum noise level.',
    },
    { key: 'color', ...COLOR },
  ],
  motherboard: [
    {
      key: 'socket',
      label: 'Socket',
      kind: 'multi',
      specName: 'Socket / CPU',
      unit: null,
      better: null,
    },
    {
      key: 'form-factor',
      label: 'Form factor',
      kind: 'multi',
      specName: 'Form Factor',
      unit: null,
      better: null,
    },
    {
      key: 'memory-max',
      label: 'Memory max',
      kind: 'range',
      specName: 'Memory Max',
      unit: 'GB',
      better: 'higher',
    },
    {
      key: 'memory-slots',
      label: 'Memory slots',
      kind: 'range',
      specName: 'Memory Slots',
      unit: 'slots',
      better: 'higher',
    },
    { key: 'color', ...COLOR },
  ],
  memory: [
    {
      key: 'memory-generation',
      label: 'Generation',
      kind: 'multi',
      specName: null,
      unit: null,
      better: null,
    },
    {
      key: 'memory-speed',
      label: 'Speed',
      kind: 'range',
      specName: null,
      unit: 'MT/s',
      better: 'higher',
    },
    {
      key: 'memory-kit-capacity',
      label: 'Kit capacity',
      kind: 'range',
      specName: null,
      unit: 'GB',
      better: 'higher',
    },
    {
      key: 'memory-module-count',
      label: 'Modules',
      kind: 'multi',
      specName: null,
      unit: 'modules',
      better: null,
    },
    {
      key: 'cas-latency',
      label: 'CAS latency',
      kind: 'range',
      specName: 'CAS Latency',
      unit: 'CL',
      better: 'lower',
    },
    {
      key: 'first-word-latency',
      label: 'First word latency',
      kind: 'range',
      specName: 'First Word Latency',
      unit: 'ns',
      better: 'lower',
    },
    { key: 'color', ...COLOR },
  ],
  'internal-hard-drive': [
    {
      key: 'capacity',
      label: 'Capacity',
      kind: 'range',
      specName: 'Capacity',
      unit: 'GB',
      better: 'higher',
    },
    { key: 'storage-kind', label: 'Kind', kind: 'multi', specName: null, unit: null, better: null },
    {
      key: 'hdd-rpm',
      label: 'HDD speed',
      kind: 'multi',
      specName: null,
      unit: 'RPM',
      better: 'higher',
    },
    {
      key: 'interface',
      label: 'Interface',
      kind: 'multi',
      specName: 'Interface',
      unit: null,
      better: null,
    },
    {
      key: 'form-factor',
      label: 'Form factor',
      kind: 'multi',
      specName: 'Form Factor',
      unit: null,
      better: null,
    },
    {
      key: 'cache',
      label: 'Cache',
      kind: 'range',
      specName: 'Cache',
      unit: 'MB',
      better: 'higher',
      displayFactor: 1000,
    },
  ],
  'video-card': [
    {
      key: 'chipset',
      label: 'Chipset',
      kind: 'multi',
      specName: 'Chipset',
      unit: null,
      better: null,
    },
    {
      key: 'gpu-vendor',
      label: 'GPU vendor',
      kind: 'multi',
      specName: null,
      unit: null,
      better: null,
    },
    {
      key: 'vram',
      label: 'Memory',
      kind: 'range',
      specName: 'Memory',
      unit: 'GB',
      better: 'higher',
    },
    {
      key: 'core-clock',
      label: 'Core clock',
      kind: 'range',
      specName: 'Core Clock',
      unit: 'MHz',
      better: 'higher',
    },
    {
      key: 'boost-clock',
      label: 'Boost clock',
      kind: 'range',
      specName: 'Boost Clock',
      unit: 'MHz',
      better: 'higher',
    },
    { key: 'length', label: 'Length', kind: 'range', specName: 'Length', unit: 'mm', better: null },
    { key: 'color', ...COLOR },
  ],
  'power-supply': [
    {
      key: 'wattage',
      label: 'Wattage',
      kind: 'range',
      specName: 'Wattage',
      unit: 'W',
      better: 'higher',
    },
    {
      key: 'efficiency',
      label: 'Efficiency rating',
      kind: 'multi',
      specName: 'Efficiency Rating',
      unit: null,
      better: 'higher',
      valueOrder: ['80+', '80+ Bronze', '80+ Silver', '80+ Gold', '80+ Platinum', '80+ Titanium'],
    },
    {
      key: 'modular',
      label: 'Modular',
      kind: 'multi',
      specName: 'Modular',
      unit: null,
      better: null,
    },
    { key: 'psu-type', label: 'Type', kind: 'multi', specName: 'Type', unit: null, better: null },
    { key: 'color', ...COLOR },
  ],
  case: [
    { key: 'case-type', label: 'Type', kind: 'multi', specName: 'Type', unit: null, better: null },
    {
      key: 'side-panel',
      label: 'Side panel',
      kind: 'multi',
      specName: 'Side Panel',
      unit: null,
      better: null,
    },
    {
      key: 'case-psu-included',
      label: 'Power supply included',
      kind: 'multi',
      specName: null,
      unit: null,
      better: null,
    },
    {
      key: 'internal-35-bays',
      label: 'Internal 3.5" bays',
      kind: 'range',
      specName: 'Internal 3.5" Bays',
      unit: 'bays',
      better: 'higher',
    },
    {
      key: 'external-volume',
      label: 'External volume',
      kind: 'range',
      specName: 'External Volume',
      unit: 'L',
      better: null,
    },
    { key: 'color', ...COLOR },
  ],
};

/** Looks up a facet definition, or undefined when the key does not belong to the category. */
export function getFacet(category: CategorySlug, key: string): FacetDefinition | undefined {
  return FACET_REGISTRY[category].find((f) => f.key === key);
}

/** Facet key for a raw spec name within a category, if the registry maps it directly. */
export function facetKeyForSpec(category: CategorySlug, specName: string): string | null {
  return FACET_REGISTRY[category].find((f) => f.specName === specName)?.key ?? null;
}

/**
 * Key specs shown in listing rows (mini ledger) and joined into the generated spec summary.
 * `summaryLabel` is appended to the value text in the summary; null means the value stands alone.
 */
export interface KeySpecDefinition {
  specName: string;
  label: string;
  summaryLabel: string | null;
}

export const KEY_SPECS: Record<CategorySlug, readonly KeySpecDefinition[]> = {
  cpu: [
    { specName: 'Core Count', label: 'Cores', summaryLabel: 'cores' },
    { specName: 'Performance Core Clock', label: 'Base clock', summaryLabel: 'base clock' },
    { specName: 'Performance Core Boost Clock', label: 'Boost clock', summaryLabel: 'boost clock' },
    { specName: 'TDP', label: 'TDP', summaryLabel: 'TDP' },
  ],
  'cpu-cooler': [
    { specName: 'Radiator Size', label: 'Radiator', summaryLabel: 'radiator' },
    { specName: 'Fan RPM', label: 'Fan RPM', summaryLabel: 'fan speed' },
    { specName: 'Noise Level', label: 'Noise', summaryLabel: 'noise level' },
  ],
  motherboard: [
    { specName: 'Socket / CPU', label: 'Socket', summaryLabel: 'socket' },
    { specName: 'Form Factor', label: 'Form factor', summaryLabel: 'form factor' },
    { specName: 'Memory Max', label: 'Memory max', summaryLabel: 'max memory' },
    { specName: 'Memory Slots', label: 'Slots', summaryLabel: 'memory slots' },
  ],
  memory: [
    { specName: 'Speed', label: 'Speed', summaryLabel: null },
    { specName: 'Modules', label: 'Modules', summaryLabel: null },
    { specName: 'CAS Latency', label: 'CAS', summaryLabel: 'CAS latency' },
  ],
  'internal-hard-drive': [
    { specName: 'Capacity', label: 'Capacity', summaryLabel: null },
    { specName: 'Type', label: 'Type', summaryLabel: null },
    { specName: 'Interface', label: 'Interface', summaryLabel: null },
    { specName: 'Form Factor', label: 'Form factor', summaryLabel: 'form factor' },
  ],
  'video-card': [
    { specName: 'Chipset', label: 'Chipset', summaryLabel: null },
    { specName: 'Memory', label: 'Memory', summaryLabel: 'memory' },
    { specName: 'Boost Clock', label: 'Boost clock', summaryLabel: 'boost clock' },
    { specName: 'Length', label: 'Length', summaryLabel: 'length' },
  ],
  'power-supply': [
    { specName: 'Wattage', label: 'Wattage', summaryLabel: null },
    { specName: 'Efficiency Rating', label: 'Efficiency', summaryLabel: 'efficiency' },
    { specName: 'Modular', label: 'Modular', summaryLabel: 'modular' },
    { specName: 'Type', label: 'Type', summaryLabel: 'form factor' },
  ],
  case: [
    { specName: 'Type', label: 'Type', summaryLabel: null },
    { specName: 'Side Panel', label: 'Side panel', summaryLabel: 'side panel' },
    { specName: 'Power Supply', label: 'PSU', summaryLabel: 'power supply' },
    { specName: 'External Volume', label: 'Volume', summaryLabel: 'volume' },
  ],
};

/** Sentence-case label for a raw spec name ("Socket / CPU" → "Socket / CPU", "Core Count" → "Core count"). */
export function specLabel(specName: string): string {
  const words = specName.split(' ');
  return words.map((w, i) => (i === 0 || /[A-Z0-9]{2,}/.test(w) ? w : w.toLowerCase())).join(' ');
}
