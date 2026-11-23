import { Star } from 'lucide-react';
import styles from './StarRating.module.css';

export interface StarRatingProps {
  /** 1–5, may be fractional (an average). */
  value: number;
  /** Number of reviews; omitted for a single review's rating. */
  count?: number;
  size?: 'sm' | 'md';
}

const STARS = [1, 2, 3, 4, 5];

/**
 * Store review stars (F-18, DESIGN.md §14). Navy, never amber; the text equivalent ("4.5 out of
 * 5 stars, 12 reviews") is what screen readers hear. Only store reviews are ever shown as stars,
 * never the source catalog's rating count (DQ-08).
 */
export function StarRating({ value, count, size = 'sm' }: StarRatingProps) {
  const label =
    `${value} out of 5 stars` +
    (count === undefined ? '' : `, ${count} ${count === 1 ? 'review' : 'reviews'}`);
  return (
    <span className={`${styles.rating} ${styles[size]}`}>
      <span className="visually-hidden">{label}</span>
      <span className={styles.stars} aria-hidden="true">
        <span className={styles.row}>
          {STARS.map((n) => (
            <Star key={n} className={styles.star} />
          ))}
        </span>
        {/* Dynamic fill width: the share of five stars. */}
        <span className={styles.fill} style={{ width: `${(value / 5) * 100}%` }}>
          {STARS.map((n) => (
            <Star key={n} className={`${styles.star} ${styles.filled}`} />
          ))}
        </span>
      </span>
      {count !== undefined && (
        <span className={styles.count} aria-hidden="true">
          {value.toFixed(1)} ({count.toLocaleString('en-CA')})
        </span>
      )}
    </span>
  );
}
