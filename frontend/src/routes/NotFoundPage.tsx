import { Link } from 'react-router';
import { CATEGORY_LABELS, CATEGORY_SLUGS } from '@bha/shared';
import { EmptyState } from '../components/EmptyState';
import { HeaderSearch } from '../features/layout/HeaderSearch';
import { usePageTitle } from '../lib/use-page-title';
import styles from './NotFoundPage.module.css';

export function NotFoundPage({ title = "This page isn't here" }: { title?: string }) {
  usePageTitle('Not found');
  return (
    <EmptyState
      headingLevel="h1"
      title={title}
      actions={
        <div className={styles.actions}>
          <div className={styles.search}>
            <HeaderSearch id="not-found-search" />
          </div>
          <ul className={styles.links} role="list">
            {CATEGORY_SLUGS.map((slug) => (
              <li key={slug}>
                <Link to={`/c/${slug}`}>{CATEGORY_LABELS[slug].plural}</Link>
              </li>
            ))}
          </ul>
        </div>
      }
    >
      Search the catalog or pick a category.
    </EmptyState>
  );
}
