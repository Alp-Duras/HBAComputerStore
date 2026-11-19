import {
  CATEGORY_SPEC_NAMES,
  KEY_SPECS,
  deriveAvailability,
  facetKeyForSpec,
  specLabel,
  type ProductSummary,
  type SpecValue,
} from '@bha/shared';
import type { CatalogItem, SpecRow } from '../../dao/product-dao';
import type { PricingService } from '../pricing/pricing-service';

/** The source dataset's "no image" placeholder (9,650 products, DQ-04). */
export const PLACEHOLDER_IMAGE_URL = 'https://fr.pcpartpicker.com/static/forever/img/no-image.png';

/** Hosts allowed by the CSP `img-src` (API.md §7). Other hosts fall back to the placeholder. */
const IMAGE_HOST =
  /^https:\/\/(cdna\.pcpartpicker\.com|m\.media-amazon\.com|[a-z0-9-]+\.ssl-images-amazon\.com)\//;

/** API image URL: local upload, allow-listed hotlink, or null for the category placeholder. */
export function normaliseImageUrl(
  item: Pick<CatalogItem, 'imagePath' | 'imageUrl'>,
): string | null {
  if (item.imagePath) return `/uploads/${item.imagePath}`;
  if (!item.imageUrl || item.imageUrl === PLACEHOLDER_IMAGE_URL) return null;
  return IMAGE_HOST.test(item.imageUrl) ? item.imageUrl : null;
}

function containsIgnoreCase(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

/**
 * Display name (F-07, API.md "Display name composition"). Video cards gain their chipset and
 * memory when the stored name lacks them; the stored name itself is never changed.
 */
export function composeDisplayName(
  item: Pick<CatalogItem, 'name' | 'categorySlug'>,
  specs: SpecRow[],
): string {
  if (item.categorySlug !== 'video-card') return item.name;
  let name = item.name;
  const chipset = specs.find((s) => s.specName === 'Chipset')?.valueText;
  const memory = specs.find((s) => s.specName === 'Memory')?.valueText;
  if (chipset && !containsIgnoreCase(name, chipset)) name += ` ${chipset}`;
  if (memory && !containsIgnoreCase(name, memory)) name += ` ${memory}`;
  return name;
}

function toSpecValue(item: CatalogItem, spec: SpecRow, label: string): SpecValue {
  return {
    key: facetKeyForSpec(item.categorySlug, spec.specName),
    label,
    valueText: spec.valueText,
    valueNum: spec.valueNum,
    unit: spec.unit,
  };
}

/** Up to four key specs in registry order, only those the product has. */
export function keySpecsOf(item: CatalogItem, specs: SpecRow[]): SpecValue[] {
  const result: SpecValue[] = [];
  for (const def of KEY_SPECS[item.categorySlug]) {
    const spec = specs.find((s) => s.specName === def.specName);
    if (spec) result.push(toSpecValue(item, spec, def.label));
  }
  return result;
}

/** "8 cores, 4.7 GHz base clock, …": built only from specs that exist (DQ-05). */
export function specSummaryOf(item: CatalogItem, specs: SpecRow[]): string | null {
  const parts: string[] = [];
  for (const def of KEY_SPECS[item.categorySlug]) {
    const spec = specs.find((s) => s.specName === def.specName);
    if (spec)
      parts.push(def.summaryLabel ? `${spec.valueText} ${def.summaryLabel}` : spec.valueText);
  }
  return parts.length > 0 ? parts.slice(0, 4).join(', ') : null;
}

/** Every spec, in the category's verified order then by name, plus the missing verified names. */
export function fullSpecsOf(
  item: CatalogItem,
  specs: SpecRow[],
): { specs: SpecValue[]; missing: string[] } {
  const order = CATEGORY_SPEC_NAMES[item.categorySlug];
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };
  const sorted = [...specs].sort(
    (a, b) => rank(a.specName) - rank(b.specName) || a.specName.localeCompare(b.specName),
  );
  return {
    specs: sorted.map((s) => ({
      ...toSpecValue(item, s, specLabel(s.specName)),
      name: s.specName,
    })),
    missing: order.filter((name) => !specs.some((s) => s.specName === name)),
  };
}

export class ProductMapper {
  constructor(
    private readonly pricing: PricingService,
    private readonly lowStockThreshold: number,
  ) {}

  /** The listing/cart shape of a product (API.md §6 ProductSummary). */
  toSummary(item: CatalogItem, specs: SpecRow[]): ProductSummary {
    return {
      id: item.id,
      sku: item.sku,
      name: item.name,
      displayName: composeDisplayName(item, specs),
      category: { slug: item.categorySlug, name: item.categoryName },
      brand: { id: item.brandId, name: item.brandName },
      price: this.pricing.priceOf(item),
      availability: this.availabilityOf(item),
      stockQuantity: item.stockQuantity,
      imageUrl: normaliseImageUrl(item),
      keySpecs: keySpecsOf(item, specs),
      ratingCount: item.ratingCount,
      reviewSummary: null,
    };
  }

  /** Availability from the effective price and live app.db stock. Inactive items cannot be bought. */
  availabilityOf(item: CatalogItem): ProductSummary['availability'] {
    if (!item.isActive && item.priceCadCents !== null) return 'out_of_stock';
    return deriveAvailability(item.priceCadCents, item.stockQuantity, this.lowStockThreshold);
  }
}
