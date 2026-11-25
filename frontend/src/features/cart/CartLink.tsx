import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatMoney } from '@bha/shared';
import { useCart } from '../../api/cart';
import styles from './CartLink.module.css';

/** Header cart link with the item-count badge and, at lg+, the subtotal (DESIGN.md §5, §15). */
export function CartLink({ icon }: { icon: ReactNode }) {
  const cart = useCart();
  const count = cart.data?.itemCount ?? 0;
  const previous = useRef(count);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (count > previous.current) {
      setPulse(true);
      const t = window.setTimeout(() => setPulse(false), 200);
      previous.current = count;
      return () => window.clearTimeout(t);
    }
    previous.current = count;
  }, [count]);

  const label = count === 1 ? 'Cart, 1 item' : `Cart, ${count} items`;
  return (
    <Link to="/cart" className={styles.link} aria-label={label}>
      <span className={styles.icon}>
        {icon}
        {count > 0 && (
          <span
            className={pulse ? `${styles.badge} ${styles.pulse}` : styles.badge}
            aria-hidden="true"
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </span>
      <span className={styles.text}>
        <span className={styles.label}>Cart</span>
        {count > 0 && cart.data && (
          <span className={styles.subtotal}>{formatMoney(cart.data.totals.subtotal)}</span>
        )}
      </span>
      <span className="visually-hidden" aria-live="polite">
        {cart.data ? label : ''}
      </span>
    </Link>
  );
}
