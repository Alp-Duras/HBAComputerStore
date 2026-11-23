import type { Availability } from '@bha/shared';
import styles from './AvailabilityTag.module.css';

export interface AvailabilityTagProps {
  availability: Availability;
  stockQuantity: number;
  /** Detail page: "In stock: 40 available" (R-20). */
  showQuantity?: boolean;
}

/** The four availability states, always as text (DESIGN.md §2). Price-unavailable shows nothing. */
export function AvailabilityTag({
  availability,
  stockQuantity,
  showQuantity = false,
}: AvailabilityTagProps) {
  switch (availability) {
    case 'in_stock':
      return (
        <span className={`${styles.tag} ${styles.inStock}`}>
          <span className={styles.marker} aria-hidden="true" />
          {showQuantity ? `In stock: ${stockQuantity} available` : 'In stock'}
        </span>
      );
    case 'low_stock':
      return <span className={`${styles.tag} ${styles.low}`}>Only {stockQuantity} left</span>;
    case 'out_of_stock':
      return <span className={`${styles.tag} ${styles.out}`}>Out of stock</span>;
    case 'price_unavailable':
      return null;
  }
}
