import { ApiError } from '../../api/apiClient';
import { useAdminReviews, useSetReviewStatus } from '../../api/reviews';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Cell, DataTable, Row } from '../../components/DataTable';
import { Skeleton } from '../../components/Skeleton';
import { formatAdminDate } from './admin-utils';
import styles from '../../routes/admin/Admin.module.css';

/** Reviews of one product with Hide / Show (F-18); each change is audit-logged by the API. */
export function AdminReviews({ productId }: { productId: number }) {
  const reviews = useAdminReviews(productId);
  const setStatus = useSetReviewStatus(productId);

  return (
    <section className={styles.panel} aria-labelledby="reviews">
      <h2 id="reviews" className={styles.panelTitle}>
        Reviews
      </h2>
      {reviews.isPending ? (
        <Skeleton shape="line" count={3} />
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
        />
      ) : reviews.data.length === 0 ? (
        <p className={styles.muted}>No reviews for this product.</p>
      ) : (
        <DataTable
          caption="Reviews of this product"
          dense
          busy={reviews.isFetching || setStatus.isPending}
          columns={[
            { label: 'Rating', numeric: true },
            { label: 'Title' },
            { label: 'Author' },
            { label: 'Purchase' },
            { label: 'Date' },
            { label: 'Status' },
            { label: 'Action' },
          ]}
        >
          {reviews.data.map((r) => (
            <Row key={r.id}>
              <Cell numeric>{r.rating}</Cell>
              <Cell>{r.title}</Cell>
              <Cell>{r.author}</Cell>
              <Cell>{r.verifiedPurchase ? 'Verified' : 'Unverified'}</Cell>
              <Cell>{formatAdminDate(r.createdAt)}</Cell>
              <Cell>
                {r.status === 'published' ? (
                  'Published'
                ) : (
                  <span className={`${styles.tag} ${styles.tagOut}`}>Hidden</span>
                )}
              </Cell>
              <Cell>
                <Button
                  size="sm"
                  aria-label={`${r.status === 'published' ? 'Hide' : 'Show'} the review "${r.title}"`}
                  disabled={setStatus.isPending}
                  onClick={() =>
                    setStatus.mutate({
                      id: r.id,
                      status: r.status === 'published' ? 'hidden' : 'published',
                    })
                  }
                >
                  {r.status === 'published' ? 'Hide' : 'Show'}
                </Button>
              </Cell>
            </Row>
          ))}
        </DataTable>
      )}
      {setStatus.isError && (
        <Banner tone="danger" role="alert" title="We couldn't change the review.">
          {setStatus.error instanceof ApiError ? setStatus.error.message : 'Try again.'}
        </Banner>
      )}
    </section>
  );
}
