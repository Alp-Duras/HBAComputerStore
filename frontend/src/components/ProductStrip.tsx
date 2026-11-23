import type { ReactNode } from 'react';
import type { ProductSummary } from '@bha/shared';
import { ProductCard } from './ProductRow';
import styles from './ProductStrip.module.css';

export interface ProductStripProps {
  title: string;
  /** Id for the heading, which labels the section. */
  headingId: string;
  /** Keep the heading for screen readers only (the strip sits under a visible disclosure). */
  headingHidden?: boolean;
  products: ProductSummary[];
  /** Controls beside the title (for example "Clear"). */
  headerAction?: ReactNode;
  /** One plain sentence under the title explaining where the list comes from. */
  note?: ReactNode;
  /** Purchase action per card (Add to cart), supplied by the cart feature. */
  cardAction?: (product: ProductSummary) => ReactNode;
  /** Replaces the cards (loading skeleton or error banner). */
  children?: ReactNode;
}

/**
 * A titled, horizontally scrolling row of grid cards (DESIGN.md §14): recently viewed, best
 * sellers. The page never scrolls sideways; only the strip does.
 */
export function ProductStrip({
  title,
  headingId,
  headingHidden = false,
  products,
  headerAction,
  note,
  cardAction,
  children,
}: ProductStripProps) {
  return (
    <section className={styles.strip} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className={headingHidden ? 'visually-hidden' : styles.title}>
          {title}
        </h2>
        {headerAction}
      </div>
      {note && <p className={styles.note}>{note}</p>}
      {children ?? (
        <ul className={styles.list} role="list">
          {products.map((p) => (
            <li key={p.id} className={styles.item}>
              <ProductCard product={p} action={cardAction?.(p)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
