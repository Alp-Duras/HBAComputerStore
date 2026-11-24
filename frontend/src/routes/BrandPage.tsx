import { Link, useParams, useSearchParams } from 'react-router';
import { CATEGORY_LABELS } from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useBrand } from '../api/catalog';
import { Banner } from '../components/Banner';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { ProductListing } from '../features/catalog/ProductListing';
import { usePageTitle } from '../lib/use-page-title';
import { NotFoundPage } from './NotFoundPage';
import styles from './BrandPage.module.css';

/** `/brands/:brandId`: every product of one brand, optionally within a category (R-21). */
export function BrandPage() {
  const id = Number(useParams().brandId);
  const brand = useBrand(id);
  const [params] = useSearchParams();
  const category = params.get('category') ?? undefined;
  usePageTitle(brand.data?.name ?? (brand.isError ? 'Not found' : 'Brand'));

  if (!Number.isInteger(id) || (brand.error instanceof ApiError && brand.error.status === 404)) {
    return <NotFoundPage title="This brand isn't in the catalog" />;
  }
  if (brand.isPending) return <Skeleton shape="row" count={4} />;
  if (brand.isError) {
    return (
      <Banner
        tone="danger"
        role="alert"
        title="We couldn't load this brand."
        requestId={brand.error instanceof ApiError ? brand.error.requestId : null}
        actions={
          <Button size="sm" onClick={() => void brand.refetch()}>
            Retry
          </Button>
        }
      >
        Check your connection and try again.
      </Banner>
    );
  }

  const b = brand.data;
  return (
    <ProductListing
      key={`${b.id}-${category ?? 'all'}`}
      title={b.name}
      brandFixed
      fixed={{ brand: String(b.id), category }}
      breadcrumbs={
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: 'Brands', to: '/brands' },
            { label: b.name },
          ]}
        />
      }
      subtitle={
        <nav aria-label={`${b.name} categories`} className={styles.categories}>
          <Link
            to={`/brands/${b.id}`}
            aria-current={!category ? 'page' : undefined}
            className={styles.chip}
          >
            All ({b.productCount.toLocaleString('en-CA')})
          </Link>
          {b.categories.map((c) => (
            <Link
              key={c.slug}
              to={`/brands/${b.id}?category=${c.slug}`}
              aria-current={category === c.slug ? 'page' : undefined}
              className={styles.chip}
            >
              {CATEGORY_LABELS[c.slug].plural} ({c.productCount.toLocaleString('en-CA')})
            </Link>
          ))}
        </nav>
      }
      emptyActions={<Link to={`/brands/${b.id}`}>Clear all filters</Link>}
    />
  );
}
