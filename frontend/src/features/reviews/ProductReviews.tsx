import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { ReviewDto, ReviewSummaryDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useDeleteReview, useProductReviews } from '../../api/reviews';
import { useSession } from '../../api/session';
import { Banner } from '../../components/Banner';
import { Button, buttonClassName } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Skeleton } from '../../components/Skeleton';
import { StarRating } from '../../components/StarRating';
import { ReviewForm } from './ReviewForm';
import styles from './Reviews.module.css';

const dateFormat = (iso: string) =>
  new Date(iso).toLocaleDateString('en-CA', { dateStyle: 'medium' });

/** The product page's reviews section (F-18, DESIGN.md §8). */
export function ProductReviews({ productId }: { productId: number }) {
  const [page, setPage] = useState(1);
  const reviews = useProductReviews(productId, page);
  const session = useSession();
  const location = useLocation();
  const [mode, setMode] = useState<'idle' | 'writing' | 'editing'>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useDeleteReview(productId);

  const meta = reviews.data?.meta;
  const own = meta?.ownReview ?? null;
  const signedIn = Boolean(session.data);
  // The author's own review is shown in its own box above the list, not twice.
  const others = (reviews.data?.data ?? []).filter((r) => r.id !== own?.id);
  const next = encodeURIComponent(`${location.pathname}#reviews-title`);

  const done = (message: string) => {
    setMode('idle');
    setNotice(message);
  };

  return (
    <section aria-labelledby="reviews-title" className={styles.section}>
      <h2 id="reviews-title" className={styles.title}>
        Reviews
      </h2>
      {reviews.isPending ? (
        <Skeleton shape="line" count={4} />
      ) : reviews.isError ? (
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load the reviews."
          requestId={reviews.error instanceof ApiError ? reviews.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void reviews.refetch()}>
              Retry
            </Button>
          }
        >
          Check your connection and try again.
        </Banner>
      ) : (
        <>
          <ReviewSummary summary={meta!.summary} />
          {notice && (
            <Banner tone="success" role="status">
              {notice}
            </Banner>
          )}
          {mode === 'writing' || (mode === 'editing' && own) ? (
            <ReviewForm
              productId={productId}
              {...(mode === 'editing' && own ? { existing: own } : {})}
              onDone={done}
              onCancel={() => setMode('idle')}
            />
          ) : own ? (
            <div className={styles.own}>
              <p className={styles.ownTitle}>
                Your review
                {own.status === 'hidden' && (
                  <span className={styles.hiddenNote}> (hidden by the store)</span>
                )}
              </p>
              <ReviewItem review={own} />
              <div className={styles.formActions}>
                <Button
                  size="sm"
                  onClick={() => {
                    setNotice(null);
                    setMode('editing');
                  }}
                >
                  Edit review
                </Button>
                <Button size="sm" variant="tertiary" onClick={() => setConfirmDelete(true)}>
                  Delete review
                </Button>
              </div>
            </div>
          ) : signedIn ? (
            <Button
              onClick={() => {
                setNotice(null);
                setMode('writing');
              }}
            >
              Write a review
            </Button>
          ) : (
            <p className={styles.signIn}>
              <Link to={`/sign-in?next=${next}`} className={buttonClassName('secondary', 'sm')}>
                Sign in to write a review
              </Link>
            </p>
          )}

          {others.length === 0 ? (
            <p className={styles.empty}>
              {own
                ? 'No other reviews yet.'
                : 'No reviews yet. Customers who sign in can review this part.'}
            </p>
          ) : (
            <ol className={styles.list}>
              {others.map((r) => (
                <li key={r.id} className={styles.item}>
                  <ReviewItem review={r} />
                </li>
              ))}
            </ol>
          )}
          {meta!.totalPages > 1 && (
            <div className={styles.pager}>
              <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Newer reviews
              </Button>
              <span className={styles.pageText}>
                Page {page} of {meta!.totalPages}
              </span>
              <Button
                size="sm"
                disabled={page >= meta!.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Older reviews
              </Button>
            </div>
          )}
          <Dialog
            open={confirmDelete}
            title="Delete your review?"
            onClose={() => setConfirmDelete(false)}
            actions={
              <>
                <Button
                  variant="danger"
                  loading={remove.isPending}
                  onClick={async () => {
                    if (!own) return;
                    try {
                      await remove.mutateAsync(own.id);
                      setConfirmDelete(false);
                      done('Your review was deleted.');
                    } catch {
                      setConfirmDelete(false);
                      setNotice(null);
                    }
                  }}
                >
                  Delete review
                </Button>
                <Button variant="tertiary" onClick={() => setConfirmDelete(false)}>
                  Keep review
                </Button>
              </>
            }
          >
            This removes your rating and text from the product page.
          </Dialog>
          {remove.isError && (
            <Banner tone="danger" role="alert" title="We couldn't delete your review.">
              {remove.error instanceof ApiError ? remove.error.message : 'Try again.'}
            </Banner>
          )}
        </>
      )}
    </section>
  );
}

function ReviewSummary({ summary }: { summary: ReviewSummaryDto }) {
  if (summary.count === 0 || summary.average === null) return null;
  const max = Math.max(...summary.distribution);
  return (
    <div className={styles.summary}>
      <div className={styles.average}>
        <span className={styles.averageValue}>{summary.average.toFixed(1)}</span>
        <StarRating value={summary.average} size="md" />
        <span className={styles.averageCount}>
          {summary.count} {summary.count === 1 ? 'review' : 'reviews'}
        </span>
      </div>
      <table className={styles.distribution}>
        <caption className="visually-hidden">Reviews by star rating</caption>
        <tbody>
          {[5, 4, 3, 2, 1].map((star) => {
            const n = summary.distribution[star - 1]!;
            return (
              <tr key={star}>
                <th scope="row" className={styles.barLabel}>
                  {star} {star === 1 ? 'star' : 'stars'}
                </th>
                <td className={styles.barCell}>
                  <span className={styles.barTrack} aria-hidden="true">
                    {/* Dynamic width: this rating's share of the largest group. */}
                    <span
                      className={styles.bar}
                      style={{ width: max > 0 ? `${(n / max) * 100}%` : '0%' }}
                    />
                  </span>
                </td>
                <td className={styles.barCount}>{n}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ReviewItem({ review }: { review: ReviewDto }) {
  return (
    <article className={styles.review} aria-labelledby={`review-${review.id}-title`}>
      <div className={styles.reviewHead}>
        <StarRating value={review.rating} />
        <h3 id={`review-${review.id}-title`} className={styles.reviewTitle}>
          {review.title}
        </h3>
      </div>
      <p className={styles.reviewMeta}>
        <span
          className={review.verifiedPurchase ? styles.verified : styles.unverified}
          title={
            review.verifiedPurchase
              ? 'The reviewer has ordered this part from this store.'
              : 'The reviewer has not ordered this part from this store.'
          }
        >
          {review.verifiedPurchase ? 'Verified purchase' : 'Unverified purchase'}
        </span>
        <span className={styles.metaSep} aria-hidden="true" />
        <span>{review.author}</span>
        <span className={styles.metaSep} aria-hidden="true" />
        <time dateTime={review.createdAt}>{dateFormat(review.createdAt)}</time>
      </p>
      {/* Plain text only: React escapes it, and line breaks are kept by CSS. */}
      <p className={styles.reviewBody}>{review.body}</p>
    </article>
  );
}
