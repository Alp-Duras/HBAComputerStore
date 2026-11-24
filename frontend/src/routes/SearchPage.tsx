import { Link, useSearchParams } from 'react-router';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { ProductListing } from '../features/catalog/ProductListing';
import { usePageTitle } from '../lib/use-page-title';

/** `/search?q=`: the listing in search mode, sorted by best match (R-17). */
export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const title = q ? `Results for "${q}"` : 'Search';
  usePageTitle(title);
  return (
    <ProductListing
      title={title}
      fixed={{}}
      breadcrumbs={<Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Search' }]} />}
      emptyActions={<Link to="/c/all">Browse all parts</Link>}
    />
  );
}
