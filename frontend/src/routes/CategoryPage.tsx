import { Link, useParams, useSearchParams } from 'react-router';
import { CATEGORY_LABELS, isCategorySlug, type CategorySlug } from '@bha/shared';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { ProductListing } from '../features/catalog/ProductListing';
import { BestSellers } from '../features/engagement/BestSellers';
import { usePageTitle } from '../lib/use-page-title';
import { NotFoundPage } from './NotFoundPage';

/** `/c/all` and `/c/:categorySlug` (R-15, R-21). */
export function CategoryPage() {
  const { categorySlug = 'all' } = useParams();
  const q = useSearchParams()[0].get('q')?.trim();
  const isAll = categorySlug === 'all';
  const valid = isAll || isCategorySlug(categorySlug);
  const title = isAll
    ? 'All parts'
    : valid
      ? CATEGORY_LABELS[categorySlug as keyof typeof CATEGORY_LABELS].plural
      : '';
  usePageTitle(valid ? title : 'Not found');
  if (!valid) return <NotFoundPage />;

  return (
    <ProductListing
      key={categorySlug}
      title={title}
      fixed={{ category: isAll ? undefined : categorySlug }}
      breadcrumbs={<Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: title }]} />}
      subtitle={
        q ? (
          <p>
            Results for “{q}”.{' '}
            <Link to={`/search?q=${encodeURIComponent(q)}`}>Search all categories</Link>
          </p>
        ) : isAll ? undefined : (
          <BestSellers category={categorySlug as CategorySlug} collapsible />
        )
      }
      emptyActions={<Link to={isAll ? '/' : `/c/${categorySlug}`}>Clear all filters</Link>}
    />
  );
}
