import { z } from 'zod';
import { CATEGORY_SLUGS, type ProductSummary } from './catalog';

/** Best sellers count orders placed in this many days (F-19). */
export const BEST_SELLER_WINDOW_DAYS = 30;
/** Below this many qualifying orders the strip falls back to "Most rated" (F-19). */
export const BEST_SELLER_MIN_ORDERS = 5;
export const BEST_SELLER_MAX_LIMIT = 12;

/**
 * `GET /api/products/best-sellers` (F-19). `sales` ranks by units sold in the window; with too
 * few orders it is `most_rated`, ranked by the source dataset's rating count, and the UI must
 * title it "Most rated", never "Best sellers".
 */
export interface BestSellersDto {
  source: 'sales' | 'most_rated';
  windowDays: number;
  items: ProductSummary[];
}

const single = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (Array.isArray(v) ? v[v.length - 1] : v), schema);

export const bestSellersQuerySchema = z.strictObject({
  category: single(z.enum(CATEGORY_SLUGS)).optional(),
  limit: single(
    z
      .string()
      .regex(/^\d+$/, 'Enter a whole number.')
      .transform(Number)
      .pipe(z.number().int().min(1).max(BEST_SELLER_MAX_LIMIT)),
  ).optional(),
});
export type BestSellersQuery = z.infer<typeof bestSellersQuerySchema>;
