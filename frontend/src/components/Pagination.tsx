import { Link } from 'react-router';
import styles from './Pagination.module.css';

export interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  /** Builds the link for a page number (keeps the rest of the URL state). */
  hrefFor: (page: number) => string;
  onNavigate?: () => void;
}

/** The page numbers to show: first, last, and a window around the current page. */
export function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

/** Numbered pages with Prev/Next and "Showing 1–48 of 1,809" (DESIGN.md §7.1). */
export function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  hrefFor,
  onNavigate,
}: PaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const fmt = (n: number) => n.toLocaleString('en-CA');
  return (
    <div className={styles.bar}>
      <p className={styles.status}>
        Showing {fmt(from)}–{fmt(to)} of {fmt(total)}
      </p>
      {totalPages > 1 && (
        <nav aria-label="Pagination">
          <ul className={styles.list}>
            <li>
              {page > 1 ? (
                <Link to={hrefFor(page - 1)} className={styles.step} onClick={onNavigate}>
                  Prev
                </Link>
              ) : (
                <span className={`${styles.step} ${styles.disabled}`}>Prev</span>
              )}
            </li>
            {pageWindow(page, totalPages).map((p, i) =>
              p === 'gap' ? (
                <li key={`gap-${i}`} className={styles.gap} aria-hidden="true">
                  …
                </li>
              ) : (
                <li key={p}>
                  <Link
                    to={hrefFor(p)}
                    className={p === page ? `${styles.page} ${styles.current}` : styles.page}
                    aria-current={p === page ? 'page' : undefined}
                    aria-label={`Page ${p}`}
                    onClick={onNavigate}
                  >
                    {p}
                  </Link>
                </li>
              ),
            )}
            <li>
              {page < totalPages ? (
                <Link to={hrefFor(page + 1)} className={styles.step} onClick={onNavigate}>
                  Next
                </Link>
              ) : (
                <span className={`${styles.step} ${styles.disabled}`}>Next</span>
              )}
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
