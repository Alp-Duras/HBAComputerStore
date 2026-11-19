import type { ConversionSnapshotDto, PriceDto } from './pricing';

export const CATEGORY_SLUGS = [
  'cpu',
  'cpu-cooler',
  'motherboard',
  'memory',
  'internal-hard-drive',
  'video-card',
  'power-supply',
  'case',
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export function isCategorySlug(value: string): value is CategorySlug {
  return (CATEGORY_SLUGS as readonly string[]).includes(value);
}

/** UI wording per category: plural nav labels and sentence-case singular names. */
export const CATEGORY_LABELS: Record<CategorySlug, { plural: string; singular: string }> = {
  cpu: { plural: 'CPUs', singular: 'CPU' },
  'cpu-cooler': { plural: 'CPU coolers', singular: 'CPU cooler' },
  motherboard: { plural: 'Motherboards', singular: 'Motherboard' },
  memory: { plural: 'Memory', singular: 'Memory' },
  'internal-hard-drive': { plural: 'Storage', singular: 'Storage' },
  'video-card': { plural: 'Video cards', singular: 'Video card' },
  'power-supply': { plural: 'Power supplies', singular: 'Power supply' },
  case: { plural: 'Cases', singular: 'Case' },
};

/**
 * The verified spec names per category (DATABASE.md §3.4). Used for the "Not listed" rows on
 * detail pages and to restrict admin-entered spec names.
 */
export const CATEGORY_SPEC_NAMES: Record<CategorySlug, readonly string[]> = {
  cpu: [
    'Core Count',
    'Performance Core Clock',
    'Performance Core Boost Clock',
    'TDP',
    'Microarchitecture',
    'Integrated Graphics',
  ],
  'cpu-cooler': ['Fan RPM', 'Noise Level', 'Radiator Size', 'Color'],
  motherboard: ['Socket / CPU', 'Form Factor', 'Memory Max', 'Memory Slots', 'Color'],
  memory: ['Speed', 'Modules', 'CAS Latency', 'First Word Latency', 'Color'],
  'internal-hard-drive': ['Capacity', 'Type', 'Interface', 'Form Factor', 'Cache'],
  'video-card': ['Chipset', 'Memory', 'Core Clock', 'Boost Clock', 'Length', 'Color'],
  'power-supply': ['Wattage', 'Efficiency Rating', 'Modular', 'Type', 'Color'],
  case: ['Type', 'Side Panel', 'Power Supply', 'Internal 3.5" Bays', 'External Volume', 'Color'],
};

export type Availability = 'in_stock' | 'low_stock' | 'out_of_stock' | 'price_unavailable';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

/** The single availability rule (PRODUCT.md FR-CAT-2). Inactive products are never purchasable. */
export function deriveAvailability(
  priceCents: number | null,
  stockQuantity: number,
  lowStockThreshold: number = DEFAULT_LOW_STOCK_THRESHOLD,
): Availability {
  if (priceCents === null) return 'price_unavailable';
  if (stockQuantity <= 0) return 'out_of_stock';
  if (stockQuantity <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

export interface CategoryDto {
  slug: CategorySlug;
  name: string;
  productCount: number;
  purchasableCount: number;
}

export interface BrandRef {
  id: number;
  name: string;
}

export interface BrandDto extends BrandRef {
  productCount: number;
}

export interface BrandDetailDto extends BrandRef {
  productCount: number;
  categories: { slug: CategorySlug; name: string; productCount: number }[];
}

export interface SpecValue {
  /** Facet registry key, or null when the spec is not in the registry. */
  key: string | null;
  /** Raw spec_name (detail only). */
  name?: string;
  label: string;
  /** Display value: always use this for display. */
  valueText: string;
  valueNum: number | null;
  unit: string | null;
}

export interface ProductSummary {
  id: number;
  sku: string;
  name: string;
  displayName: string;
  category: { slug: CategorySlug; name: string };
  brand: BrandRef;
  price: PriceDto | null;
  availability: Availability;
  stockQuantity: number;
  imageUrl: string | null;
  keySpecs: SpecValue[];
  ratingCount: number;
  /** Store reviews (F-18): null until the product has a published review. Never `ratingCount`. */
  reviewSummary: ReviewStats | null;
}

/** Average of published store reviews (one decimal) and their count. */
export interface ReviewStats {
  average: number;
  count: number;
}

export interface ProductDetail extends ProductSummary {
  description: string | null;
  specSummary: string | null;
  specs: SpecValue[];
  missingSpecs: string[];
  conversionSnapshot: ConversionSnapshotDto | null;
  sourceUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FacetDto =
  | {
      key: string;
      label: string;
      kind: 'multi';
      unit: string | null;
      values: { value: string; count: number }[];
    }
  | {
      key: string;
      label: string;
      kind: 'range';
      unit: string | null;
      min: number | null;
      max: number | null;
      coverage: number;
    };

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** Brand counts under the current filters (the brand selection itself is ignored). */
export interface BrandFacetDto {
  id: number;
  name: string;
  count: number;
}

/** Filter-rail data for a listing (`GET /api/categories/:slug/facets`, and listing meta). */
export interface ListingFacetsDto {
  facets: FacetDto[];
  brands: BrandFacetDto[];
  /** Effective CAD price bounds in cents under the other filters. */
  price: { min: number | null; max: number | null };
  /** In stock / out of stock counts under the other filters (T-8.2). Unpriced products are neither. */
  stock: { in: number; out: number };
}
