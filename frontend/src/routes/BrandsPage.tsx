import { Link } from 'react-router';
import type { BrandDto } from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useBrands } from '../api/catalog';
import { Banner } from '../components/Banner';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { usePageTitle } from '../lib/use-page-title';
import styles from './BrandsPage.module.css';

function groupByInitial(brands: BrandDto[]): [string, BrandDto[]][] {
  const groups = new Map<string, BrandDto[]>();
  for (const b of brands) {
    const first = b.name.charAt(0).toUpperCase();
    const key = /[A-Z]/.test(first) ? first : '0–9';
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups.entries()].sort(([a], [b]) =>
    a === '0–9' ? -1 : b === '0–9' ? 1 : a.localeCompare(b),
  );
}

/** `/brands`: A to Z index with live counts (R-21). */
export function BrandsPage() {
  usePageTitle('Brands');
  const brands = useBrands();
  const groups = brands.data ? groupByInitial(brands.data) : [];

  return (
    <div className={styles.page}>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Brands' }]} />
      <div className={styles.titleRow}>
        <h1 className={styles.title}>Brands</h1>
        {brands.data && (
          <p className={styles.count}>{brands.data.length.toLocaleString('en-CA')} brands</p>
        )}
      </div>
      {brands.isPending ? (
        <Skeleton shape="line" count={12} />
      ) : brands.isError ? (
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load the brands."
          requestId={brands.error instanceof ApiError ? brands.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void brands.refetch()}>
              Retry
            </Button>
          }
        >
          Check your connection and try again.
        </Banner>
      ) : (
        <>
          <nav aria-label="Brand initials" className={styles.jump}>
            {groups.map(([letter]) => (
              <a key={letter} href={`#brands-${letter}`} className={styles.jumpLink}>
                {letter}
              </a>
            ))}
          </nav>
          <div className={styles.groups}>
            {groups.map(([letter, list]) => (
              <section key={letter} aria-labelledby={`brands-${letter}`} className={styles.group}>
                <h2 id={`brands-${letter}`} className={styles.letter}>
                  {letter}
                </h2>
                <ul className={styles.list} role="list">
                  {list.map((b) => (
                    <li key={b.id} className={styles.item}>
                      <Link to={`/brands/${b.id}`}>{b.name}</Link>
                      <span className={styles.itemCount}>
                        {b.productCount.toLocaleString('en-CA')}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
