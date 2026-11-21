import { z } from 'zod';
import type { PageMeta } from './catalog';

export const REVIEW_TITLE_MAX = 120;
export const REVIEW_BODY_MAX = 4000;
export const REVIEWS_PAGE_SIZE = 10;

export type ReviewStatus = 'published' | 'hidden';

/** One review as the public sees it (F-18). Text is plain text; the UI never renders HTML. */
export interface ReviewDto {
  id: number;
  rating: number;
  title: string;
  body: string;
  /** First name and last initial ("Sam R."). */
  author: string;
  createdAt: string;
  updatedAt: string;
  /** True when the reviewer has any order containing the product (computed at read time). */
  verifiedPurchase: boolean;
  status: ReviewStatus;
}

/** Published-review statistics for one product. `distribution[0]` counts 1-star reviews. */
export interface ReviewSummaryDto {
  average: number | null;
  count: number;
  distribution: [number, number, number, number, number];
}

/** `GET /api/products/:productId/reviews` meta. `ownReview` is the signed-in user's review. */
export interface ReviewListMeta extends PageMeta {
  summary: ReviewSummaryDto;
  ownReview: ReviewDto | null;
}

const title = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(REVIEW_TITLE_MAX, `Keep the title to ${REVIEW_TITLE_MAX} characters.`);
const body = z
  .string()
  .trim()
  .min(1, 'Write a few words about the part.')
  .max(REVIEW_BODY_MAX, `Keep the review to ${REVIEW_BODY_MAX} characters.`);
const rating = z
  .number({ error: 'Choose a rating from 1 to 5 stars.' })
  .int('Choose a rating from 1 to 5 stars.')
  .min(1, 'Choose a rating from 1 to 5 stars.')
  .max(5, 'Choose a rating from 1 to 5 stars.');

/** `POST /api/products/:productId/reviews`. */
export const createReviewSchema = z.strictObject({ rating, title, body });
export type CreateReviewRequest = z.infer<typeof createReviewSchema>;

/** `PATCH /api/reviews/:reviewId`: any subset of the fields, at least one. */
export const updateReviewSchema = z
  .strictObject({ rating: rating.optional(), title: title.optional(), body: body.optional() })
  .refine((v) => Object.keys(v).length > 0, 'Change at least one field.');
export type UpdateReviewRequest = z.infer<typeof updateReviewSchema>;

/** `PATCH /api/admin/reviews/:reviewId`. */
export const adminReviewStatusSchema = z.strictObject({
  status: z.enum(['published', 'hidden'], { error: 'Choose published or hidden.' }),
});
export type AdminReviewStatusRequest = z.infer<typeof adminReviewStatusSchema>;

export const reviewIdParamsSchema = z.strictObject({
  reviewId: z
    .string()
    .regex(/^\d+$/, 'Enter a whole number.')
    .transform(Number)
    .pipe(z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)),
});

export const reviewsQuerySchema = z.strictObject({
  page: z
    .string()
    .regex(/^\d+$/, 'Enter a whole number.')
    .transform(Number)
    .pipe(z.number().int().min(1).max(100_000))
    .optional(),
});
