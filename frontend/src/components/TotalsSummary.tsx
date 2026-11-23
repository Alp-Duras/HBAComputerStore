import { formatMoney, type CartTotalsDto, type TotalsDto } from '@bha/shared';
import styles from './TotalsSummary.module.css';

export interface TotalsSummaryProps {
  totals: TotalsDto | CartTotalsDto;
  /** Cart estimates say "Estimated total"; quotes and orders say "Total". */
  estimate?: boolean;
  /** Show the previous totals dimmed while a change is pending (optimistic quantities). */
  pending?: boolean;
}

function isCartTotals(t: TotalsDto | CartTotalsDto): t is CartTotalsDto {
  return 'amountToFreeShipping' in t;
}

/**
 * Renders backend totals exactly as received (R-80): subtotal, discounts when non-zero,
 * shipping, one line per tax component and the total. It never computes an amount.
 */
export function TotalsSummary({ totals, estimate = false, pending = false }: TotalsSummaryProps) {
  const method = totals.shippingMethod === 'express' ? 'Express' : 'Regular';
  const toFree = isCartTotals(totals) ? totals.amountToFreeShipping.cents : 0;
  return (
    <div
      className={pending ? `${styles.summary} ${styles.pending}` : styles.summary}
      aria-busy={pending || undefined}
    >
      <dl className={styles.list}>
        <div className={styles.row}>
          <dt>Subtotal</dt>
          <dd className={styles.amount}>{formatMoney(totals.subtotal)}</dd>
        </div>
        {totals.discount.cents > 0 && (
          <div className={styles.row}>
            <dt>Discounts</dt>
            <dd className={styles.amount}>−{formatMoney(totals.discount)}</dd>
          </div>
        )}
        <div className={styles.row}>
          <dt>Shipping ({method})</dt>
          <dd className={styles.amount}>
            {totals.shipping.cents === 0 && totals.subtotal.cents > 0
              ? 'Free'
              : formatMoney(totals.shipping)}
          </dd>
        </div>
        {totals.taxLines.map((line) => (
          <div className={styles.row} key={line.code}>
            <dt>{line.label}</dt>
            <dd className={styles.amount}>{formatMoney(line.amount)}</dd>
          </div>
        ))}
        {totals.province === null && (
          <div className={styles.row}>
            <dt>Taxes</dt>
            <dd className={styles.muted}>Choose a province</dd>
          </div>
        )}
        <div className={`${styles.row} ${styles.total}`}>
          <dt>{estimate ? 'Estimated total' : 'Total'}</dt>
          <dd className={styles.amount}>{formatMoney(totals.total)}</dd>
        </div>
      </dl>
      {isCartTotals(totals) && totals.subtotal.cents > 0 && (
        <p className={styles.hint}>
          {toFree > 0
            ? `Add ${formatMoney(totals.amountToFreeShipping)} more for free shipping.`
            : `Free shipping on orders of ${formatMoney(totals.freeShippingThreshold).replace('.00', '')} or more.`}
        </p>
      )}
    </div>
  );
}
