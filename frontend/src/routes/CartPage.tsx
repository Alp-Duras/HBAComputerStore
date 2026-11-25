import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  CATEGORY_LABELS,
  CATEGORY_SLUGS,
  PROVINCE_CODES,
  PROVINCE_NAMES,
  type ProvinceCode,
} from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useCart, useCartProvince } from '../api/cart';
import { Banner } from '../components/Banner';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Select } from '../components/Select';
import { Skeleton } from '../components/Skeleton';
import { TotalsSummary } from '../components/TotalsSummary';
import { CartLine } from '../features/cart/CartLine';
import { RecentlyViewed } from '../features/engagement/RecentlyViewed';
import { usePageTitle } from '../lib/use-page-title';
import styles from './CartPage.module.css';

/** `/cart`: lines, quantity changes, server totals with a province estimate (R-22 to R-26, R-80). */
export function CartPage() {
  usePageTitle('Cart');
  const cart = useCart();
  const [province, setProvince] = useCartProvince();
  const navigate = useNavigate();
  const [pending, setPending] = useState<ReadonlySet<number>>(new Set());
  const onPendingChange = useCallback((id: number, isPending: boolean) => {
    setPending((prev) => {
      const next = new Set(prev);
      if (isPending) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  if (cart.isPending) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Cart</h1>
        <Skeleton shape="row" count={3} />
      </div>
    );
  }
  if (cart.isError) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Cart</h1>
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load your cart."
          requestId={cart.error instanceof ApiError ? cart.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void cart.refetch()}>
              Retry
            </Button>
          }
        >
          Check your connection and try again. Your cart is saved.
        </Banner>
      </div>
    );
  }

  const data = cart.data;
  if (data.lines.length === 0) {
    return (
      <div className={styles.page}>
        <EmptyState
          headingLevel="h1"
          title="Your cart is empty"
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
          Browse a category to find parts.
        </EmptyState>
        <RecentlyViewed />
      </div>
    );
  }

  const blocked = data.lines.some((l) => l.issue);
  const itemLabel = data.itemCount === 1 ? '1 item' : `${data.itemCount} items`;
  return (
    <div className={styles.page}>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <h1 className={styles.title} tabIndex={-1}>
        Cart ({itemLabel})
      </h1>
      <div className={styles.layout}>
        <section aria-label="Cart items" className={styles.lines}>
          <ul role="list" className={styles.list}>
            {data.lines.map((line) => (
              <CartLine key={line.product.id} line={line} onPendingChange={onPendingChange} />
            ))}
          </ul>
          <Link to="/c/all" className={styles.continue}>
            Continue shopping
          </Link>
        </section>
        <aside className={styles.summary} aria-labelledby="summary-title">
          <h2 id="summary-title" className={styles.summaryTitle}>
            Order summary
          </h2>
          <Select
            label="Province or territory (for tax)"
            value={province ?? ''}
            onChange={(e) => setProvince((e.target.value || null) as ProvinceCode | null)}
            options={[
              { value: '', label: 'Choose a province' },
              ...PROVINCE_CODES.map((code) => ({ value: code, label: PROVINCE_NAMES[code] })),
            ]}
          />
          <div aria-live="polite">
            <TotalsSummary
              totals={data.totals}
              estimate
              pending={pending.size > 0 || cart.isFetching}
            />
          </div>
          <Button
            variant="primary"
            size="lg"
            full
            disabled={!data.canCheckout || pending.size > 0}
            aria-describedby={blocked ? 'checkout-blocked' : undefined}
            onClick={() => navigate('/checkout')}
          >
            Check out
          </Button>
          {blocked && (
            <p id="checkout-blocked" className={styles.blocked}>
              Fix the highlighted items before checking out.
            </p>
          )}
          <p className={styles.note}>
            Catalog prices use the fixed 2026-10-21 EUR conversion snapshot. Taxes are estimated for
            this demonstration store and are not tax advice.
          </p>
        </aside>
      </div>
    </div>
  );
}
