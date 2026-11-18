import type { CategorySlug } from '@bha/shared';

/** A derived facet value (product_facets row without the product id). */
export interface DerivedFacet {
  facetKey: string;
  valueText: string | null;
  valueNum: number | null;
}

/**
 * Derivation rules from DATABASE.md §6.8. Each rule reads one verified spec and returns null when
 * the value does not match; nothing is guessed.
 */
export const FACET_RULES: {
  category: CategorySlug;
  specName: string;
  derive: (valueText: string) => DerivedFacet[] | null;
}[] = [
  {
    category: 'memory',
    specName: 'Speed',
    derive: (v) => {
      const m = /^(DDR\d?)-(\d+)$/.exec(v);
      if (!m) return null;
      return [
        { facetKey: 'memory-generation', valueText: m[1]!, valueNum: null },
        { facetKey: 'memory-speed', valueText: m[2]!, valueNum: Number(m[2]) },
      ];
    },
  },
  {
    category: 'memory',
    specName: 'Modules',
    derive: (v) => {
      const count = /^(\d+) x /.exec(v);
      if (!count) return null;
      const out: DerivedFacet[] = [
        { facetKey: 'memory-module-count', valueText: count[1]!, valueNum: Number(count[1]) },
      ];
      const gb = /^(\d+) x (\d+)GB$/.exec(v);
      if (gb) {
        const total = Number(gb[1]) * Number(gb[2]);
        out.push({ facetKey: 'memory-kit-capacity', valueText: `${total} GB`, valueNum: total });
      }
      return out;
    },
  },
  {
    category: 'internal-hard-drive',
    specName: 'Type',
    derive: (v) => {
      if (v === 'SSD' || v === 'Hybrid')
        return [{ facetKey: 'storage-kind', valueText: v, valueNum: null }];
      const rpm = /^(\d+) RPM$/.exec(v);
      if (!rpm) return null;
      return [
        { facetKey: 'storage-kind', valueText: 'HDD', valueNum: null },
        { facetKey: 'hdd-rpm', valueText: v, valueNum: Number(rpm[1]) },
      ];
    },
  },
  {
    category: 'video-card',
    specName: 'Chipset',
    derive: (v) => {
      const first = v.split(' ')[0]?.toLowerCase() ?? '';
      const vendor = ['geforce', 'quadro', 'rtx', 'titan'].includes(first)
        ? 'NVIDIA'
        : ['radeon', 'firepro'].includes(first)
          ? 'AMD'
          : first === 'arc'
            ? 'Intel'
            : 'Other';
      return [{ facetKey: 'gpu-vendor', valueText: vendor, valueNum: null }];
    },
  },
  {
    category: 'case',
    specName: 'Power Supply',
    derive: (v) => [
      { facetKey: 'case-psu-included', valueText: v === 'None' ? 'No' : 'Yes', valueNum: null },
    ],
  },
];
