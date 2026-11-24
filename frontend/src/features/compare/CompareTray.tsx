import { X } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { CATEGORY_LABELS, COMPARE_MIN } from '@bha/shared';
import { Button, buttonClassName } from '../../components/Button';
import { ProductImage } from '../../components/ProductImage';
import { clearCompare, removeFromCompare, useCompareTray } from '../../lib/compare-tray';
import { inSentence } from '../../lib/text';
import styles from './CompareTray.module.css';

/** The compare tray docked to the bottom of every page except `/compare` (DESIGN.md §9). */
export function CompareTray() {
  const items = useCompareTray();
  const { pathname } = useLocation();
  if (items.length === 0 || pathname === '/compare') return null;
  const category = CATEGORY_LABELS[items[0]!.category];
  const ready = items.length >= COMPARE_MIN;

  return (
    <>
      <div className={styles.spacer} aria-hidden="true" />
      <section className={styles.tray} aria-label="Compare tray">
        <div className={styles.inner}>
          <p className={styles.label}>
            Compare {inSentence(category.plural)} ({items.length} of 4)
          </p>
          <ul className={styles.items} role="list">
            {items.map((item) => (
              <li key={item.id} className={styles.item}>
                <ProductImage src={item.imageUrl} alt="" category={item.category} size="thumb" />
                <span className={styles.name} title={item.displayName}>
                  {item.displayName}
                </span>
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove ${item.displayName} from compare`}
                  onClick={() => removeFromCompare(item.id)}
                >
                  <X aria-hidden="true" className={styles.removeIcon} />
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            {ready ? (
              <Link
                to={`/compare?ids=${items.map((i) => i.id).join(',')}`}
                className={buttonClassName('primary')}
              >
                Compare ({items.length})
              </Link>
            ) : (
              <span className={styles.hint}>Add one more part to compare</span>
            )}
            <Button variant="tertiary" size="sm" onClick={clearCompare}>
              Clear
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
