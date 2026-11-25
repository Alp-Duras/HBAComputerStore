import { ExternalLink } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { CATEGORY_LABELS } from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useProduct } from '../api/catalog';
import { AvailabilityTag } from '../components/AvailabilityTag';
import { Banner } from '../components/Banner';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Button } from '../components/Button';
import { Price } from '../components/Price';
import { ProductImage } from '../components/ProductImage';
import { Skeleton } from '../components/Skeleton';
import { SpecTable } from '../components/SpecLedger';
import { ProductBuyActions } from '../features/cart/ProductBuyActions';
import { CompareToggle } from '../features/compare/CompareToggle';
import { RecentlyViewed } from '../features/engagement/RecentlyViewed';
import { ProductReviews } from '../features/reviews/ProductReviews';
import { recordRecentlyViewed } from '../lib/recently-viewed';
import { usePageTitle } from '../lib/use-page-title';
import { NotFoundPage } from './NotFoundPage';
import styles from './ProductPage.module.css';

/** `/p/:productId/:slug`: product detail with exact stock (R-20, R-73). */
export function ProductPage() {
  const id = Number(useParams().productId);
  const product = useProduct(id);
  usePageTitle(product.data?.displayName ?? (product.isError ? 'Not found' : 'Product'));
  const loadedId = product.data?.id;
  useEffect(() => {
    if (loadedId !== undefined) recordRecentlyViewed(loadedId);
  }, [loadedId]);

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    (product.error instanceof ApiError && product.error.status === 404)
  ) {
    return <NotFoundPage title="This part isn't in the catalog" />;
  }
  if (product.isPending) {
    return (
      <div className={styles.layout} aria-busy="true">
        <Skeleton shape="block" />
        <div>
          <Skeleton shape="line" count={3} />
          <Skeleton shape="ledger" count={6} />
        </div>
      </div>
    );
  }
  if (product.isError) {
    return (
      <Banner
        tone="danger"
        role="alert"
        title="We couldn't load this part."
        requestId={product.error instanceof ApiError ? product.error.requestId : null}
        actions={
          <Button size="sm" onClick={() => void product.refetch()}>
            Retry
          </Button>
        }
      >
        Check your connection and try again.
      </Banner>
    );
  }

  const p = product.data;
  const categoryLabel = CATEGORY_LABELS[p.category.slug];
  const purchasable = p.availability === 'in_stock' || p.availability === 'low_stock';

  return (
    <div className={styles.page}>
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: categoryLabel.plural, to: `/c/${p.category.slug}` },
          { label: p.displayName },
        ]}
      />
      <div className={styles.layout}>
        <div className={styles.imageColumn}>
          <ProductImage
            src={p.imageUrl}
            alt={p.displayName}
            category={p.category.slug}
            size="detail"
            eager
          />
        </div>
        <section className={styles.buyBox} aria-labelledby="product-title">
          <h1 id="product-title" className={styles.title}>
            {p.displayName}
          </h1>
          <p className={styles.meta}>
            <Link to={`/brands/${p.brand.id}`}>{p.brand.name}</Link>
            <span className={styles.metaSep} aria-hidden="true" />
            <Link to={`/c/${p.category.slug}`}>{categoryLabel.singular}</Link>
            <span className={styles.metaSep} aria-hidden="true" />
            <span>
              SKU <span className={styles.sku}>{p.sku}</span>
            </span>
          </p>
          <Price price={p.price} size="lg" snapshot={p.conversionSnapshot} />
          <AvailabilityTag
            availability={p.availability}
            stockQuantity={p.stockQuantity}
            showQuantity
          />
          {purchasable ? (
            <ProductBuyActions product={p} />
          ) : (
            <p className={styles.unavailable}>This part is not available to buy right now.</p>
          )}
          <CompareToggle product={p} />
          {p.specSummary && (
            <div className={styles.summary}>
              <h2 className={styles.summaryTitle}>Spec summary</h2>
              <p>{p.specSummary}</p>
            </div>
          )}
        </section>
      </div>
      <section aria-labelledby="specs-title" className={styles.section}>
        <h2 id="specs-title" className={styles.sectionTitle}>
          Specifications
        </h2>
        <SpecTable
          specs={p.specs}
          missing={p.missingSpecs}
          caption={`Specifications of ${p.displayName}`}
        />
      </section>
      {p.description && (
        <section aria-labelledby="description-title" className={styles.section}>
          <h2 id="description-title" className={styles.sectionTitle}>
            Description
          </h2>
          <p className={styles.prose}>{p.description}</p>
        </section>
      )}
      <ProductReviews productId={p.id} />
      {p.sourceUrl && (
        <p className={styles.source}>
          Source:{' '}
          <a
            href={p.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.sourceLink}
          >
            view this part on PCPartPicker
            <ExternalLink aria-hidden="true" className={styles.external} />
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </p>
      )}
      <RecentlyViewed excludeId={p.id} />
    </div>
  );
}
