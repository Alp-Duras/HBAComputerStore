import { LayoutGrid, List, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_BROWSE_SORT, isCategorySlug, type SortKey } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useCategories, useProducts } from '../../api/catalog';
import { AppliedFilters } from '../../components/AppliedFilters';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Pagination } from '../../components/Pagination';
import { PricingNote } from '../../components/PricingNote';
import { ProductCard, ProductRow } from '../../components/ProductRow';
import { Select } from '../../components/Select';
import { Sheet } from '../../components/Sheet';
import { Skeleton } from '../../components/Skeleton';
import { readStorage, writeStorage } from '../../lib/storage';
import { toApiSearch } from '../../lib/url';
import { AddToCartButton } from '../cart/AddToCartButton';
import { CompareToggle } from '../compare/CompareToggle';
import { FilterRail, appliedChips } from './FilterRail';
import { useListingParams } from './use-listing-params';
import styles from './ProductListing.module.css';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'popularity', label: 'Most popular' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'name_desc', label: 'Name: Z to A' },
  { value: 'newest', label: 'Newest' },
];

type ViewMode = 'list' | 'grid';
const VIEW_KEY = 'bha:listing-view';

export interface ProductListingProps {
  title: string;
  /** Route-level fixed API filters (category, brand). */
  fixed: Record<string, string | undefined>;
  breadcrumbs?: ReactNode;
  /** Brand pages hide the brand filter group. */
  brandFixed?: boolean;
  /** Rendered when nothing matches. */
  emptyActions?: ReactNode;
  /** Extra line under the title (search term). */
  subtitle?: ReactNode;
}

/** Shared listing layout for categories, brands and search (DESIGN.md §7). */
export function ProductListing({
  title,
  fixed,
  breadcrumbs,
  brandFixed = false,
  emptyActions,
  subtitle,
}: ProductListingProps) {
  const listing = useListingParams();
  const { params, set, update, hrefForPage } = listing;
  const categories = useCategories();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const search = toApiSearch(params, fixed);
  const query = useProducts(search);
  const [view, setView] = useState<ViewMode>(() =>
    readStorage(VIEW_KEY) === 'list' ? 'list' : 'grid',
  );
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => writeStorage(VIEW_KEY, view), [view]);

  const hasQuery = params.has('q') || fixed.q !== undefined;
  const defaultSort = hasQuery ? 'relevance' : DEFAULT_BROWSE_SORT;
  const sort = params.get('sort') ?? defaultSort;
  const sortOptions = hasQuery
    ? [{ value: 'relevance', label: 'Best match' }, ...SORT_OPTIONS]
    : SORT_OPTIONS;
  const meta = query.data?.meta;
  const products = query.data?.data ?? [];
  const total = meta?.total ?? 0;
  const countLabel = `${total.toLocaleString('en-CA')} ${total === 1 ? 'result' : 'results'}`;
  const category = fixed.category && isCategorySlug(fixed.category) ? fixed.category : undefined;
  const categoryTotal = categories.data?.find((c) => c.slug === category)?.productCount;
  const chips = appliedChips(meta, category, listing);
  const clearAll = () =>
    update((next) => {
      for (const key of [...next.keys()]) if (key !== 'q' && key !== 'sort') next.delete(key);
    });
  const rail = (
    <FilterRail
      meta={meta}
      category={category}
      categoryTotal={categoryTotal}
      brandFixed={brandFixed}
      listing={listing}
    />
  );

  return (
    <div className={styles.page}>
      {breadcrumbs}
      <div className={styles.titleRow}>
        <h1 className={styles.title}>{title}</h1>
        {meta && <p className={styles.count}>{countLabel}</p>}
      </div>
      {subtitle}
      <PricingNote />
      <div className={styles.withRail}>
        <aside className={styles.rail} aria-label="Filters">
          {rail}
        </aside>
        <Sheet
          open={filtersOpen}
          title="Filters"
          onClose={() => setFiltersOpen(false)}
          footer={
            <Button variant="primary" full onClick={() => setFiltersOpen(false)}>
              Show {countLabel}
            </Button>
          }
        >
          {rail}
        </Sheet>
        <div className={styles.results}>
          <div className={styles.toolbar}>
            <button
              type="button"
              className={styles.filtersButton}
              aria-haspopup="dialog"
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal aria-hidden="true" className={styles.filtersIcon} />
              Filters{chips.length > 0 ? ` (${chips.length})` : ''}
            </button>
            <div className={styles.toolbarEnd}>
              <Select
                inline
                label="Sort"
                value={sort}
                options={sortOptions}
                onChange={(e) => set('sort', e.target.value === defaultSort ? null : e.target.value)}
              />
              <div className={styles.viewToggle} role="group" aria-label="View">
                <button
                  type="button"
                  className={styles.viewButton}
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                >
                  <List aria-hidden="true" className={styles.viewIcon} /> List
                </button>
                <button
                  type="button"
                  className={styles.viewButton}
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                >
                  <LayoutGrid aria-hidden="true" className={styles.viewIcon} /> Grid
                </button>
              </div>
            </div>
          </div>
          <AppliedFilters chips={chips} onClearAll={clearAll} />
          <h2 ref={resultsHeading} id="results" className="visually-hidden" tabIndex={-1}>
            Results
          </h2>
          <p className="visually-hidden" aria-live="polite">
            {meta ? countLabel : ''}
          </p>
          <div
            className={styles.region}
            aria-busy={query.isFetching || undefined}
            data-stale={query.isPlaceholderData || undefined}
          >
            {query.isFetching && query.data && (
              <div className={styles.progress} aria-hidden="true" />
            )}
            {query.isPending ? (
              <Skeleton shape="row" count={6} />
            ) : query.isError ? (
              <Banner
                tone="danger"
                role="alert"
                title="We couldn't load these products."
                requestId={query.error instanceof ApiError ? query.error.requestId : null}
                actions={
                  <Button size="sm" onClick={() => void query.refetch()}>
                    Retry
                  </Button>
                }
              >
                {query.error instanceof ApiError && query.error.code === 'VALIDATION_ERROR'
                  ? 'Some filters in the address are not valid. Clear the filters and try again.'
                  : 'Check your connection and try again.'}
              </Banner>
            ) : products.length === 0 ? (
              <EmptyState
                title="No parts match these filters"
                actions={
                  chips.length > 0 ? (
                    <>
                      <Button size="sm" onClick={chips[chips.length - 1]!.onRemove}>
                        Remove {chips[chips.length - 1]!.label}
                      </Button>
                      <Button size="sm" variant="tertiary" onClick={clearAll}>
                        Clear all filters
                      </Button>
                    </>
                  ) : (
                    emptyActions
                  )
                }
              >
                {hasQuery
                  ? 'Try a shorter search term or remove a filter.'
                  : 'Remove a filter to see more parts.'}
              </EmptyState>
            ) : view === 'list' ? (
              <div className={styles.list}>
                {products.map((p, i) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    eagerImage={i < 4}
                    action={
                      <>
                        <AddToCartButton product={p} />
                        <CompareToggle product={p} />
                      </>
                    }
                  />
                ))}
              </div>
            ) : (
              <div className={styles.grid}>
                {products.map((p, i) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    eagerImage={i < 4}
                    action={
                      <>
                        <AddToCartButton product={p} />
                        <CompareToggle product={p} />
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </div>
          {meta && meta.total > 0 && (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              pageSize={meta.pageSize}
              hrefFor={hrefForPage}
              onNavigate={() => {
                window.scrollTo(0, 0);
                window.requestAnimationFrame(() => resultsHeading.current?.focus());
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
