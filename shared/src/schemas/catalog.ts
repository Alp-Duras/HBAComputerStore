import { z } from 'zod';
import {
  CATEGORY_SLUGS,
  type CategorySlug,
  type ListingFacetsDto,
  type PageMeta,
} from '../catalog';
import { getFacet } from '../facets';

export const SORT_KEYS = [
  'relevance',
  'price_asc',
  'price_desc',
  'name_asc',
  'name_desc',
  'popularity',
  'newest',
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Listing order when there is no search term and no `sort` ("Most popular"); searches use `relevance`. */
export const DEFAULT_BROWSE_SORT: SortKey = 'popularity';

/** Stock presets (T-8.2): `in` = priced with stock > 0, `out` = priced with stock 0. */
export const STOCK_PRESETS = ['in', 'out'] as const;
export type StockPreset = (typeof STOCK_PRESETS)[number];

/** Most product ids one `ids=` listing may name (recently viewed strip, T-8.3). */
export const MAX_LISTING_IDS = 12;

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 48;
/** Upper bound for CAD-cent price filters ($1,000,000). */
export const MAX_PRICE_CENTS = 100_000_000;

export interface RangeValue {
  min?: number;
  max?: number;
}

/** The parsed, normalised `/api/products` query (API.md §3). */
export interface ListProductsQuery {
  category?: CategorySlug;
  brand: number[];
  q?: string;
  /** Restrict to these product ids (T-8.3); at most MAX_LISTING_IDS. */
  ids?: number[];
  /** Legacy alias of `stock=in`, kept so existing links keep working. */
  availability?: 'purchasable';
  /** Stock presets; `availability=purchasable` is folded in as `in`. Empty means no stock filter. */
  stock?: StockPreset[];
  /** CAD cents. */
  minPrice?: number;
  /** CAD cents. */
  maxPrice?: number;
  facets: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  sort: SortKey;
  page: number;
  pageSize: number;
}

/** `GET /api/products` meta. Facets, brand counts and price bounds are filled for listings. */
export interface ProductListMeta extends PageMeta, ListingFacetsDto {
  appliedFilters: ListProductsQuery;
}

const queryValue = z.union([z.string(), z.array(z.string())]);
const asArray = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

const intString = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, 'Enter a whole number.')
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

const single = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (Array.isArray(v) ? v[v.length - 1] : v), schema);

const baseQuery = z.strictObject({
  category: single(z.enum(CATEGORY_SLUGS)).optional(),
  brand: z
    .preprocess(
      (v) => asArray(v as string | string[] | undefined),
      z.array(intString(1, Number.MAX_SAFE_INTEGER)).max(50),
    )
    .optional(),
  q: single(z.string().trim().min(1, 'Enter a search term.').max(100)).optional(),
  ids: z
    .preprocess(
      (v) =>
        asArray(v as string | string[] | undefined)
          .flatMap((s) => s.split(','))
          .filter((s) => s.trim() !== ''),
      z
        .array(intString(1, Number.MAX_SAFE_INTEGER))
        .min(1)
        .max(MAX_LISTING_IDS, `Ask for at most ${MAX_LISTING_IDS} products.`),
    )
    .optional(),
  availability: single(z.literal('purchasable')).optional(),
  stock: z
    .preprocess(
      (v) => asArray(v as string | string[] | undefined),
      z.array(z.enum(STOCK_PRESETS, { error: 'Stock must be in or out.' })).max(2),
    )
    .optional(),
  minPrice: single(intString(0, MAX_PRICE_CENTS)).optional(),
  maxPrice: single(intString(0, MAX_PRICE_CENTS)).optional(),
  sort: single(z.enum(SORT_KEYS)).optional(),
  page: single(intString(1, 100_000)).optional(),
  pageSize: single(intString(1, MAX_PAGE_SIZE)).optional(),
});

const RANGE_PATTERN = /^(-?\d+(?:\.\d+)?)?\.\.(-?\d+(?:\.\d+)?)?$/;

/** Parses "min..max" with either end open. Returns null when malformed or empty on both sides. */
export function parseRange(raw: string): RangeValue | null {
  const match = RANGE_PATTERN.exec(raw.trim());
  if (!match || (match[1] === undefined && match[2] === undefined)) return null;
  const range: RangeValue = {};
  if (match[1] !== undefined) range.min = Number(match[1]);
  if (match[2] !== undefined) range.max = Number(match[2]);
  if (range.min !== undefined && range.max !== undefined && range.min > range.max) return null;
  return range;
}

/**
 * zod schema for the `/api/products` and facet-count query strings. Unknown parameters, facet
 * keys outside the category registry and facets without a category are VALIDATION_ERRORs.
 */
export const listProductsQuerySchema = z
  .record(z.string(), queryValue)
  .transform((raw, ctx): ListProductsQuery => {
    const base: Record<string, unknown> = {};
    const facetParams: [string, string[]][] = [];
    const rangeParams: [string, string[]][] = [];
    for (const [key, value] of Object.entries(raw)) {
      if (key.startsWith('f_')) facetParams.push([key.slice(2), asArray(value)]);
      else if (key.startsWith('r_')) rangeParams.push([key.slice(2), asArray(value)]);
      else base[key] = value;
    }

    const parsed = baseQuery.safeParse(base);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: 'custom',
          message:
            issue.code === 'unrecognized_keys'
              ? `Unknown parameter: ${issue.keys.join(', ')}.`
              : issue.message,
          path: issue.path,
        });
      }
      return z.NEVER;
    }
    const b = parsed.data;
    const category = b.category;

    const facets: Record<string, string[]> = {};
    for (const [key, values] of facetParams) {
      const def = category ? getFacet(category, key) : undefined;
      if (!category || !def || def.kind !== 'multi') {
        ctx.addIssue({
          code: 'custom',
          message: category
            ? `Unknown filter for this category: ${key}.`
            : 'Facet filters need a category.',
          path: [`f_${key}`],
        });
        continue;
      }
      const cleaned = [...new Set(values.map((v) => v.trim()).filter((v) => v.length > 0))];
      if (cleaned.length === 0 || cleaned.length > 50 || cleaned.some((v) => v.length > 100)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Choose between 1 and 50 values.',
          path: [`f_${key}`],
        });
        continue;
      }
      facets[key] = cleaned;
    }

    const ranges: Record<string, RangeValue> = {};
    for (const [key, values] of rangeParams) {
      const def = category ? getFacet(category, key) : undefined;
      if (!category || !def || def.kind !== 'range') {
        ctx.addIssue({
          code: 'custom',
          message: category
            ? `Unknown filter for this category: ${key}.`
            : 'Range filters need a category.',
          path: [`r_${key}`],
        });
        continue;
      }
      const range = values.length === 1 && values[0] !== undefined ? parseRange(values[0]) : null;
      if (!range) {
        ctx.addIssue({ code: 'custom', message: 'Enter a range like 8..16.', path: [`r_${key}`] });
        continue;
      }
      ranges[key] = range;
    }

    if (b.minPrice !== undefined && b.maxPrice !== undefined && b.minPrice > b.maxPrice) {
      ctx.addIssue({
        code: 'custom',
        message: 'The minimum price must not exceed the maximum price.',
        path: ['minPrice'],
      });
    }
    if (b.sort === 'relevance' && b.q === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Best match sorting needs a search term.',
        path: ['sort'],
      });
    }

    const result: ListProductsQuery = {
      brand: [...new Set(b.brand ?? [])],
      facets,
      ranges,
      sort: b.sort ?? (b.q !== undefined ? 'relevance' : DEFAULT_BROWSE_SORT),
      page: b.page ?? 1,
      pageSize: b.pageSize ?? DEFAULT_PAGE_SIZE,
    };
    if (category !== undefined) result.category = category;
    if (b.q !== undefined) result.q = b.q;
    if (b.ids !== undefined) result.ids = [...new Set(b.ids)];
    if (b.availability !== undefined) result.availability = b.availability;
    const stock = new Set<StockPreset>(b.stock ?? []);
    if (b.availability === 'purchasable') stock.add('in');
    if (stock.size > 0) result.stock = STOCK_PRESETS.filter((s) => stock.has(s));
    if (b.minPrice !== undefined) result.minPrice = b.minPrice;
    if (b.maxPrice !== undefined) result.maxPrice = b.maxPrice;
    return result;
  });

export const productIdParamsSchema = z.strictObject({
  productId: intString(1, Number.MAX_SAFE_INTEGER),
});

export const brandIdParamsSchema = z.strictObject({
  brandId: intString(1, Number.MAX_SAFE_INTEGER),
});

export const categorySlugParamsSchema = z.strictObject({
  slug: z.enum(CATEGORY_SLUGS),
});

export const brandsQuerySchema = z.strictObject({
  category: single(z.enum(CATEGORY_SLUGS)).optional(),
});

export const suggestQuerySchema = z.strictObject({
  q: single(z.string().trim().min(1, 'Enter a search term.').max(100)),
  category: single(z.enum(CATEGORY_SLUGS)).optional(),
});
export type SuggestQuery = z.infer<typeof suggestQuerySchema>;
