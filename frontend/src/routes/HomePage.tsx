import { Link } from 'react-router';
import { CATEGORY_LABELS, type CategorySlug } from '@bha/shared';
import { ApiError } from '../api/apiClient';
import { useBrands, useCategories } from '../api/catalog';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { CategoryGlyph } from '../components/CategoryGlyph';
import { Skeleton } from '../components/Skeleton';
import { BestSellers } from '../features/engagement/BestSellers';
import { RecentlyViewed } from '../features/engagement/RecentlyViewed';
import { HeaderSearch } from '../features/layout/HeaderSearch';
import { usePageTitle } from '../lib/use-page-title';
import styles from './HomePage.module.css';

/** Facet shortcuts built from real high-count catalog values (DESIGN.md §6). */
const SHORTCUTS: Record<CategorySlug, { label: string; param: string; value: string }[]> = {
  cpu: [
    { label: 'Zen 5', param: 'f_microarchitecture', value: 'Zen 5' },
    { label: 'Zen 4', param: 'f_microarchitecture', value: 'Zen 4' },
  ],
  'cpu-cooler': [
    { label: '360 mm radiators', param: 'f_radiator-size', value: '360 mm' },
    { label: '240 mm radiators', param: 'f_radiator-size', value: '240 mm' },
  ],
  motherboard: [
    { label: 'AM5', param: 'f_socket', value: 'AM5' },
    { label: 'LGA1700', param: 'f_socket', value: 'LGA1700' },
  ],
  memory: [
    { label: 'DDR5', param: 'f_memory-generation', value: 'DDR5' },
    { label: 'DDR4', param: 'f_memory-generation', value: 'DDR4' },
  ],
  'internal-hard-drive': [
    { label: 'SSD', param: 'f_storage-kind', value: 'SSD' },
    { label: 'Hard drives', param: 'f_storage-kind', value: 'HDD' },
  ],
  'video-card': [
    { label: 'NVIDIA', param: 'f_gpu-vendor', value: 'NVIDIA' },
    { label: 'AMD', param: 'f_gpu-vendor', value: 'AMD' },
  ],
  'power-supply': [
    { label: '80+ Gold', param: 'f_efficiency', value: '80+ Gold' },
    { label: '80+ Platinum', param: 'f_efficiency', value: '80+ Platinum' },
  ],
  case: [
    { label: 'Tempered glass', param: 'f_side-panel', value: 'Tempered Glass' },
    { label: 'Mesh', param: 'f_side-panel', value: 'Mesh' },
  ],
};

/** Example searches that match real catalog products. */
const TRY = ['9800X3D', 'RTX 5070 Ti', 'DDR5-6000 32 GB', '2 TB NVMe'];

export function HomePage() {
  usePageTitle(null);
  const categories = useCategories();
  const brands = useBrands();
  const topBrands = brands.data
    ? [...brands.data].sort((a, b) => b.productCount - a.productCount).slice(0, 12)
    : [];

  return (
    <div className={styles.page}>
      <section className={styles.find} aria-labelledby="find-title">
        <h1 id="find-title" className={styles.findTitle}>
          Find the part
        </h1>
        <div className={styles.search}>
          <HeaderSearch id="home-search" />
        </div>
        <p className={styles.try}>
          Try:{' '}
          {TRY.map((q, i) => (
            <span key={q}>
              {i > 0 && <span className={styles.trySep} aria-hidden="true" />}
              <Link to={`/search?q=${encodeURIComponent(q)}`} className={styles.tryLink}>
                {q}
              </Link>
            </span>
          ))}
        </p>
      </section>

      <section aria-labelledby="categories-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="categories-title" className={styles.sectionTitle}>
            Shop by category
          </h2>
          <Link to="/c/all">All parts</Link>
        </div>
        {categories.isPending ? (
          <Skeleton shape="block" count={2} />
        ) : categories.isError ? (
          <Banner
            tone="danger"
            role="alert"
            title="We couldn't load the categories."
            requestId={categories.error instanceof ApiError ? categories.error.requestId : null}
            actions={
              <Button size="sm" onClick={() => void categories.refetch()}>
                Retry
              </Button>
            }
          >
            Check your connection and try again.
          </Banner>
        ) : (
          <ul className={styles.directory} role="list">
            {categories.data.map((c) => (
              <li key={c.slug} className={styles.cell}>
                <CategoryGlyph category={c.slug} className={styles.glyph} />
                <div className={styles.cellBody}>
                  <h3 className={styles.cellTitle}>
                    <Link to={`/c/${c.slug}`} className={styles.cellLink}>
                      {CATEGORY_LABELS[c.slug].plural}
                    </Link>
                  </h3>
                  <p className={styles.counts}>
                    {c.productCount.toLocaleString('en-CA')} parts
                    <br />
                    {c.purchasableCount.toLocaleString('en-CA')} available to buy
                  </p>
                  <ul
                    className={styles.shortcuts}
                    role="list"
                    aria-label={`${CATEGORY_LABELS[c.slug].plural} shortcuts`}
                  >
                    {SHORTCUTS[c.slug].map((s) => (
                      <li key={s.value}>
                        <Link to={`/c/${c.slug}?${new URLSearchParams({ [s.param]: s.value })}`}>
                          {s.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BestSellers />

      <RecentlyViewed />

      <section aria-labelledby="brands-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="brands-title" className={styles.sectionTitle}>
            Shop by brand
          </h2>
          <Link to="/brands">All brands</Link>
        </div>
        {brands.isPending ? (
          <Skeleton shape="line" count={2} />
        ) : brands.isError ? (
          <Banner tone="danger" role="alert" title="We couldn't load the brands." />
        ) : (
          <ul className={styles.brands} role="list">
            {topBrands.map((b) => (
              <li key={b.id}>
                <Link to={`/brands/${b.id}`} className={styles.brand}>
                  {b.name}{' '}
                  <span className={styles.brandCount}>
                    {b.productCount.toLocaleString('en-CA')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
