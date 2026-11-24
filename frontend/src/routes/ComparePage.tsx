import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CATEGORY_SLUGS, CATEGORY_LABELS, COMPARE_MAX, COMPARE_MIN } from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useCompare } from '../api/compare';
import { AvailabilityTag } from '../components/AvailabilityTag';
import { Banner } from '../components/Banner';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Button } from '../components/Button';
import { Checkbox } from '../components/Checkbox';
import { EmptyState } from '../components/EmptyState';
import { Price } from '../components/Price';
import { PricingNote } from '../components/PricingNote';
import { ProductImage } from '../components/ProductImage';
import { Skeleton } from '../components/Skeleton';
import { AddToCartButton } from '../features/cart/AddToCartButton';
import { removeFromCompare } from '../lib/compare-tray';
import { productPath } from '../lib/url';
import { inSentence } from '../lib/text';
import { usePageTitle } from '../lib/use-page-title';
import styles from './ComparePage.module.css';

/** Ids from `?ids=1,2,3`; anything malformed is dropped and the API validates the rest. */
function parseIds(raw: string | null): number[] {
  if (!raw) return [];
  const ids = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)].slice(0, COMPARE_MAX);
}

/** `/compare?ids=`: side-by-side comparison of 2–4 parts of one category (F-12, DESIGN.md §9). */
export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const ids = parseIds(params.get('ids'));
  const query = useCompare(ids);
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const data = query.data;
  usePageTitle(data ? `Compare ${inSentence(data.category.name)}` : 'Compare');

  const remove = (id: number) => {
    removeFromCompare(id);
    const next = ids.filter((i) => i !== id);
    setParams(next.length > 0 ? { ids: next.join(',') } : {}, { replace: true });
  };

  const crumbs = (
    <Breadcrumbs
      items={[
        { label: 'Home', to: '/' },
        ...(data ? [{ label: data.category.name, to: `/c/${data.category.slug}` }] : []),
        { label: 'Compare' },
      ]}
    />
  );

  if (ids.length < COMPARE_MIN) {
    return (
      <div className={styles.page}>
        {crumbs}
        <EmptyState
          headingLevel="h1"
          title="Choose parts to compare"
          actions={
            <ul className={styles.categoryLinks} role="list">
              {CATEGORY_SLUGS.map((slug) => (
                <li key={slug}>
                  <Link to={`/c/${slug}`}>{CATEGORY_LABELS[slug].plural}</Link>
                </li>
              ))}
            </ul>
          }
        >
          Tick Compare on {COMPARE_MIN} to {COMPARE_MAX} parts of the same category, then open the
          compare tray.
        </EmptyState>
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className={styles.page} aria-busy="true">
        {crumbs}
        <h1 className={styles.title}>Compare</h1>
        <Skeleton shape="ledger" count={8} />
      </div>
    );
  }

  if (query.isError) {
    const error = query.error instanceof ApiError ? query.error : null;
    const userFacing = error && (error.status === 400 || error.status === 404);
    return (
      <div className={styles.page}>
        {crumbs}
        <h1 className={styles.title}>Compare</h1>
        <Banner
          tone="danger"
          role="alert"
          title={userFacing ? error.message : "We couldn't load this comparison."}
          requestId={error?.requestId ?? null}
          actions={
            userFacing ? undefined : (
              <Button size="sm" onClick={() => void query.refetch()}>
                Retry
              </Button>
            )
          }
        >
          {userFacing
            ? 'Remove the parts that do not fit, or pick new ones from a category.'
            : 'Check your connection and try again.'}
        </Banner>
      </div>
    );
  }

  const { products, rows, category } = data!;
  const visibleRows = differencesOnly ? rows.filter((r) => !r.allEqual) : rows;
  const hiddenCount = rows.length - visibleRows.length;

  return (
    <div className={styles.page}>
      {crumbs}
      <h1 className={styles.title}>
        Compare {products.length} {inSentence(category.name)}
      </h1>
      <PricingNote />
      <div className={styles.toolbar}>
        <Checkbox
          label="Show differences only"
          checked={differencesOnly}
          onChange={(e) => setDifferencesOnly(e.target.checked)}
        />
        <p className={styles.legend}>
          <span className={styles.legendMark} aria-hidden="true" /> Best value, only for specs where
          higher or lower is clearly better.
        </p>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {differencesOnly ? `${hiddenCount} identical rows hidden.` : ''}
      </p>
      <div className={styles.scroller}>
        <table
          className={styles.table}
          // Dynamic minimum width: the label column plus one column per product.
          style={{
            minWidth: `calc(var(--compare-label) + var(--compare-col) * ${products.length})`,
          }}
        >
          <caption className="visually-hidden">
            Specifications of {products.length} {inSentence(category.name)} side by side
          </caption>
          <thead>
            <tr>
              <td className={styles.corner} />
              {products.map((p) => (
                <th key={p.id} scope="col" className={styles.productHead}>
                  <div className={styles.headInner}>
                    <Link to={productPath(p)} tabIndex={-1} aria-hidden="true">
                      <ProductImage
                        src={p.imageUrl}
                        alt={p.displayName}
                        category={p.category.slug}
                        size="thumb"
                      />
                    </Link>
                    <Link to={productPath(p)} className={styles.productName}>
                      {p.displayName}
                    </Link>
                    <Price price={p.price} size="sm" />
                    <AvailabilityTag
                      availability={p.availability}
                      stockQuantity={p.stockQuantity}
                    />
                    <AddToCartButton product={p} />
                    <button
                      type="button"
                      className={styles.remove}
                      onClick={() => remove(p.id)}
                      aria-label={`Remove ${p.displayName} from the comparison`}
                    >
                      Remove
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.name}>
                <th scope="row" className={styles.label}>
                  {row.label}
                  {row.better && (
                    <span className={styles.direction}>
                      {row.better === 'higher' ? 'Higher is better' : 'Lower is better'}
                    </span>
                  )}
                </th>
                {row.values.map((cell, i) => {
                  const best = row.best.includes(i);
                  return (
                    <td
                      key={products[i]!.id}
                      className={best ? `${styles.cell} ${styles.best}` : styles.cell}
                    >
                      {cell ? (
                        <span className={styles.value}>{cell.valueText}</span>
                      ) : (
                        <span className={styles.missing}>Not listed</span>
                      )}
                      {best && <span className="visually-hidden"> (best)</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visibleRows.length === 0 && (
        <p className={styles.same}>These parts list the same value for every spec.</p>
      )}
    </div>
  );
}
