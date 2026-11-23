import { formatMoney, type ConversionSnapshotDto, type PriceDto } from '@bha/shared';
import styles from './Price.module.css';

export interface PriceProps {
  price: PriceDto | null;
  size?: 'sm' | 'md' | 'lg';
  /** Detail page only: the fixed conversion basis line (DESIGN.md §2 "Price display"). */
  snapshot?: ConversionSnapshotDto | null;
}

/** The kit's only way to show a product price. It formats CAD; it never converts. */
export function Price({ price, size = 'md', snapshot }: PriceProps) {
  if (!price) {
    return (
      <div className={`${styles.price} ${styles[size]}`}>
        <span className={styles.unavailable}>Price unavailable</span>
      </div>
    );
  }
  const converted = price.basis === 'catalog_converted';
  const showSource = size === 'lg' && converted && price.source && snapshot;
  return (
    <div className={`${styles.price} ${styles[size]}`}>
      <span className={styles.line}>
        <span className={styles.amount}>{formatMoney(price.amount)}</span>
        {converted && <span className={styles.basis}>Converted</span>}
        {!converted && size === 'lg' && <span className={styles.basis}>Store price</span>}
      </span>
      {showSource && (
        <span className={styles.source}>
          Converted once from {formatMoney(price.source!)} at 1 EUR ={' '}
          {Number(snapshot.rate).toString()} CAD ({snapshot.effectiveDate}). Not a current Canadian
          retail price.
        </span>
      )}
    </div>
  );
}
