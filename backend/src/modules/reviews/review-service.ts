import {
  REVIEWS_PAGE_SIZE,
  type CreateReviewRequest,
  type ReviewDto,
  type ReviewListMeta,
  type ReviewStats,
  type ReviewStatus,
  type ReviewSummaryDto,
  type UpdateReviewRequest,
} from '@bha/shared';
import type { AuditDao } from '../../dao/audit-dao';
import type { ReviewDao, ReviewRecord } from '../../dao/review-dao';
import { sqliteToIso, transaction, type Db } from '../../db/database';
import { AppError, notFound } from '../../errors/app-error';
import type { CatalogService } from '../catalog/catalog-service';

/** Average to one decimal (display only; ratings are whole stars). */
function roundedAverage(sum: number, count: number): number {
  return Math.round((sum / count) * 10) / 10;
}

function toDto(r: ReviewRecord): ReviewDto {
  const initial = r.authorLastName.trim().charAt(0);
  return {
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    author: initial ? `${r.authorFirstName} ${initial.toUpperCase()}.` : r.authorFirstName,
    createdAt: sqliteToIso(r.createdAt),
    updatedAt: sqliteToIso(r.updatedAt),
    verifiedPurchase: r.verifiedPurchase,
    status: r.status,
  };
}

const NOT_YOURS = 'We could not find that review.';

/** Listing stars for many products; products without published reviews are absent. */
export function reviewStatsFrom(
  reviews: ReviewDao,
  productIds: number[],
): Map<number, ReviewStats> {
  const result = new Map<number, ReviewStats>();
  for (const [id, s] of reviews.statsFor(productIds)) {
    result.set(id, { average: roundedAverage(s.sum, s.count), count: s.count });
  }
  return result;
}

/**
 * Reviews and star ratings (F-18, ADR-033): signed-in users only, one review per product, owners
 * edit or delete their own (404 for anyone else), admins hide or show with an audit row.
 */
export class ReviewService {
  constructor(
    private readonly db: Db,
    private readonly reviews: ReviewDao,
    private readonly catalog: CatalogService,
    private readonly audit: AuditDao,
  ) {}

  /** Published reviews newest first, the summary, and the viewer's own review. */
  list(
    productId: number,
    page: number,
    viewerId: number | null,
  ): { data: ReviewDto[]; meta: ReviewListMeta } {
    this.requireVisibleProduct(productId);
    const summary = this.summary(productId);
    const own = viewerId === null ? undefined : this.reviews.findByOwner(productId, viewerId);
    const rows = this.reviews.listPublished(
      productId,
      REVIEWS_PAGE_SIZE,
      (page - 1) * REVIEWS_PAGE_SIZE,
    );
    return {
      data: rows.map(toDto),
      meta: {
        page,
        pageSize: REVIEWS_PAGE_SIZE,
        total: summary.count,
        totalPages: Math.ceil(summary.count / REVIEWS_PAGE_SIZE),
        summary,
        ownReview: own ? toDto(own) : null,
      },
    };
  }

  /** Average, count and 1–5 distribution of published reviews. */
  summary(productId: number): ReviewSummaryDto {
    const counts = this.reviews.ratingCounts(productId);
    const distribution = [1, 2, 3, 4, 5].map((n) => counts.get(n) ?? 0) as [
      number,
      number,
      number,
      number,
      number,
    ];
    const count = distribution.reduce((a, b) => a + b, 0);
    const sum = distribution.reduce((a, n, i) => a + n * (i + 1), 0);
    return { average: count > 0 ? roundedAverage(sum, count) : null, count, distribution };
  }

  /** Creates the user's review; `409 REVIEW_EXISTS` when they already reviewed the product. */
  create(productId: number, userId: number, input: CreateReviewRequest): ReviewDto {
    this.requireVisibleProduct(productId);
    const id = transaction(this.db, () => {
      if (this.reviews.findByOwner(productId, userId)) {
        throw new AppError(
          'REVIEW_EXISTS',
          'You have already reviewed this part. Edit your review instead.',
        );
      }
      return this.reviews.insert({ productId, userId, ...input });
    });
    return toDto(this.reviews.findById(id)!);
  }

  /** Edits the caller's own review. */
  update(reviewId: number, userId: number, input: UpdateReviewRequest): ReviewDto {
    const review = this.ownReview(reviewId, userId);
    this.reviews.update(review.id, input);
    return toDto(this.reviews.findById(review.id)!);
  }

  /** Deletes the caller's own review. */
  delete(reviewId: number, userId: number): void {
    this.reviews.delete(this.ownReview(reviewId, userId).id);
  }

  /** Every review of a product including hidden ones (admin). */
  listForAdmin(productId: number): ReviewDto[] {
    this.catalog.findItem(productId);
    return this.reviews.listAll(productId).map(toDto);
  }

  /** Hides or publishes a review, with an audit row in the same transaction. */
  setStatus(
    reviewId: number,
    status: ReviewStatus,
    actor: { userId: number; requestId: string | null },
  ): ReviewDto {
    transaction(this.db, () => {
      const review = this.reviews.findById(reviewId);
      if (!review) throw notFound(NOT_YOURS);
      this.reviews.setStatus(reviewId, status);
      this.audit.insert({
        actorUserId: actor.userId,
        action: 'review.status',
        entityType: 'review',
        entityId: reviewId,
        before: { status: review.status, productId: review.productId },
        after: { status, productId: review.productId },
        requestId: actor.requestId,
      });
    });
    return toDto(this.reviews.findById(reviewId)!);
  }

  private ownReview(reviewId: number, userId: number): ReviewRecord {
    const review = this.reviews.findById(reviewId);
    // Someone else's review is reported as missing, never as forbidden (backend/AGENTS.md).
    if (!review || review.userId !== userId) throw notFound(NOT_YOURS);
    return review;
  }

  /** Validates the product reference before any write (DATABASE.md §7). */
  private requireVisibleProduct(productId: number): void {
    const item = this.catalog.findItem(productId);
    if (!item.isActive) throw notFound("This part isn't in the catalog.");
  }
}
