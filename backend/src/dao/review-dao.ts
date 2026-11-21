import type { ReviewStatus } from '@bha/shared';
import type { Db, Statement } from '../db/database';

/** A review joined with its author and the read-time verified-purchase flag. */
export interface ReviewRecord {
  id: number;
  productId: number;
  userId: number;
  rating: number;
  title: string;
  body: string;
  status: ReviewStatus;
  authorFirstName: string;
  authorLastName: string;
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ReviewRow {
  review_id: number;
  product_id: number;
  user_id: number;
  rating: number;
  title: string;
  body: string;
  status: ReviewStatus;
  first_name: string;
  last_name: string;
  verified: number;
  created_at: string;
  updated_at: string;
}

/**
 * "Verified purchase" is computed on every read: any order of the reviewer (any status) with a
 * line for the product (DATABASE.md §6.6). It is never stored, so it turns true the moment the
 * reviewer orders the part.
 */
const SELECT_REVIEW = `SELECT r.review_id, r.product_id, r.user_id, r.rating, r.title, r.body,
    r.status, r.created_at, r.updated_at, u.first_name, u.last_name,
    EXISTS (SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.order_id
            WHERE o.user_id = r.user_id AND oi.product_id = r.product_id) AS verified
  FROM reviews r JOIN users u ON u.user_id = r.user_id`;

function mapReview(r: ReviewRow): ReviewRecord {
  return {
    id: r.review_id,
    productId: r.product_id,
    userId: r.user_id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    status: r.status,
    authorFirstName: r.first_name,
    authorLastName: r.last_name,
    verifiedPurchase: r.verified === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** All review SQL (F-18). */
export class ReviewDao {
  private readonly byIdStmt: Statement;
  private readonly byOwnerStmt: Statement;

  constructor(private readonly db: Db) {
    this.byIdStmt = db.prepare(`${SELECT_REVIEW} WHERE r.review_id = ?`);
    this.byOwnerStmt = db.prepare(`${SELECT_REVIEW} WHERE r.product_id = ? AND r.user_id = ?`);
  }

  findById(id: number): ReviewRecord | undefined {
    const row = this.byIdStmt.get(id) as ReviewRow | undefined;
    return row ? mapReview(row) : undefined;
  }

  /** The user's review of a product, whatever its status. */
  findByOwner(productId: number, userId: number): ReviewRecord | undefined {
    const row = this.byOwnerStmt.get(productId, userId) as ReviewRow | undefined;
    return row ? mapReview(row) : undefined;
  }

  /** Inserts a published review and returns its id. */
  insert(input: {
    productId: number;
    userId: number;
    rating: number;
    title: string;
    body: string;
  }): number {
    const res = this.db
      .prepare(
        'INSERT INTO reviews (product_id, user_id, rating, title, body) VALUES (?, ?, ?, ?, ?)',
      )
      .run(input.productId, input.userId, input.rating, input.title, input.body);
    return Number(res.lastInsertRowid);
  }

  /** Updates the given text fields and the timestamp. */
  update(
    id: number,
    fields: { rating?: number | undefined; title?: string | undefined; body?: string | undefined },
  ): void {
    this.db
      .prepare(
        `UPDATE reviews SET rating = coalesce(?, rating), title = coalesce(?, title),
           body = coalesce(?, body), updated_at = datetime('now') WHERE review_id = ?`,
      )
      .run(fields.rating ?? null, fields.title ?? null, fields.body ?? null, id);
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM reviews WHERE review_id = ?').run(id);
  }

  setStatus(id: number, status: ReviewStatus): void {
    this.db
      .prepare(`UPDATE reviews SET status = ?, updated_at = datetime('now') WHERE review_id = ?`)
      .run(status, id);
  }

  /** Published reviews of a product, newest first. */
  listPublished(productId: number, limit: number, offset: number): ReviewRecord[] {
    return (
      this.db
        .prepare(
          `${SELECT_REVIEW} WHERE r.product_id = ? AND r.status = 'published'
           ORDER BY r.created_at DESC, r.review_id DESC LIMIT ? OFFSET ?`,
        )
        .all(productId, limit, offset) as unknown as ReviewRow[]
    ).map(mapReview);
  }

  /** Every review of a product including hidden ones, newest first (admin). */
  listAll(productId: number): ReviewRecord[] {
    return (
      this.db
        .prepare(
          `${SELECT_REVIEW} WHERE r.product_id = ? ORDER BY r.created_at DESC, r.review_id DESC`,
        )
        .all(productId) as unknown as ReviewRow[]
    ).map(mapReview);
  }

  /** Published count per star rating (1–5) for one product. */
  ratingCounts(productId: number): Map<number, number> {
    const rows = this.db
      .prepare(
        `SELECT rating, count(*) AS n FROM reviews
         WHERE product_id = ? AND status = 'published' GROUP BY rating`,
      )
      .all(productId) as { rating: number; n: number }[];
    return new Map(rows.map((r) => [r.rating, r.n]));
  }

  /** Published average and count for many products (listing stars). */
  statsFor(productIds: number[]): Map<number, { sum: number; count: number }> {
    if (productIds.length === 0) return new Map();
    const rows = this.db
      .prepare(
        `SELECT product_id, sum(rating) AS total, count(*) AS n FROM reviews
         WHERE status = 'published' AND product_id IN (SELECT value FROM json_each(?))
         GROUP BY product_id`,
      )
      .all(JSON.stringify(productIds)) as { product_id: number; total: number; n: number }[];
    return new Map(rows.map((r) => [r.product_id, { sum: r.total, count: r.n }]));
  }
}
