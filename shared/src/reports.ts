import { z } from 'zod';
import { CATEGORY_SLUGS } from './catalog';

/** Earliest and latest years the sales report accepts (F-35). */
export const REPORT_MIN_YEAR = 2020;
export const REPORT_MAX_YEAR = 2100;

const single = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (Array.isArray(v) ? v[v.length - 1] : v), schema);
const wholeNumber = (min: number, max: number, message: string) =>
  single(
    z
      .string()
      .regex(/^\d+$/, message)
      .transform(Number)
      .pipe(z.number().int().min(min, message).max(max, message)),
  );

/**
 * `GET /api/admin/reports/sales.pdf` (T-8.7, F-35). `period=month` needs `year` and `month`;
 * `period=year` needs `year` and takes no month. `category` is a slug, `brand` a brand id.
 */
export const salesReportQuerySchema = z
  .strictObject({
    period: single(z.enum(['month', 'year'], { error: 'Choose month or year.' })),
    year: wholeNumber(REPORT_MIN_YEAR, REPORT_MAX_YEAR, 'Choose a year.'),
    month: wholeNumber(1, 12, 'Choose a month from 1 to 12.').optional(),
    category: single(z.enum(CATEGORY_SLUGS, { error: 'Choose a category.' })).optional(),
    brand: wholeNumber(1, Number.MAX_SAFE_INTEGER, 'Choose a brand.').optional(),
  })
  .superRefine((q, ctx) => {
    if (q.period === 'month' && q.month === undefined) {
      ctx.addIssue({ code: 'custom', message: 'Choose a month.', path: ['month'] });
    }
    if (q.period === 'year' && q.month !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'A yearly report takes no month.',
        path: ['month'],
      });
    }
  });
export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;
