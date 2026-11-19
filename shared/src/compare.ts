import { z } from 'zod';
import type { CategorySlug, ProductSummary } from './catalog';
import type { FacetDirection } from './facets';

/** Products one comparison may hold (F-12). */
export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;

/** One product's value in a comparison row; `null` cells render as "Not listed". */
export interface CompareCellDto {
  valueText: string;
  valueNum: number | null;
  unit: string | null;
}

/** One spec aligned across the compared products (`values[i]` belongs to `products[i]`). */
export interface CompareRowDto {
  /** Raw spec name (stable row id). */
  name: string;
  label: string;
  /** Registry direction; only `higher`/`lower` rows can carry best marks. */
  better: FacetDirection;
  values: (CompareCellDto | null)[];
  /** Indexes of the best values. Empty for neutral specs, ties across all products and mixed units. */
  best: number[];
  /** True when every product lists the same value ("Show differences only" hides it). */
  allEqual: boolean;
}

/** `GET /api/compare` (API.md §5, F-12). */
export interface CompareDto {
  category: { slug: CategorySlug; name: string };
  products: ProductSummary[];
  rows: CompareRowDto[];
}

const idList = z.preprocess(
  (v) =>
    (Array.isArray(v) ? v : [v])
      .filter((s): s is string => typeof s === 'string')
      .flatMap((s) => s.split(','))
      .map((s) => s.trim())
      .filter((s) => s !== ''),
  z
    .array(
      z
        .string()
        .regex(/^\d+$/, 'Product ids are whole numbers.')
        .transform(Number)
        .pipe(z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)),
    )
    .min(COMPARE_MIN, `Choose ${COMPARE_MIN} to ${COMPARE_MAX} parts to compare.`)
    .max(COMPARE_MAX, `Choose ${COMPARE_MIN} to ${COMPARE_MAX} parts to compare.`)
    .refine((ids) => new Set(ids).size === ids.length, 'Each part can be compared once.'),
);

/** `GET /api/compare?ids=1,2,3` (comma-separated or repeated). */
export const compareQuerySchema = z.strictObject({ ids: idList });
export type CompareQuery = z.infer<typeof compareQuerySchema>;
