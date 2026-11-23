import styles from './Skeleton.module.css';

export interface SkeletonProps {
  /** Geometry of the final element, so loading causes no layout shift. */
  shape: 'row' | 'line' | 'block' | 'ledger';
  count?: number;
  width?: string;
}

/** Rectangular loading placeholders that match the final layout (DESIGN.md §16). */
export function Skeleton({ shape, count = 1, width }: SkeletonProps) {
  return (
    <div className={styles.group} aria-hidden="true">
      {Array.from({ length: count }, (_, i) =>
        shape === 'row' ? (
          <div key={i} className={styles.row}>
            <div className={`${styles.bar} ${styles.thumb}`} />
            <div className={styles.rowBody}>
              <div className={`${styles.bar} ${styles.title}`} />
              <div className={`${styles.bar} ${styles.text}`} />
              <div className={`${styles.bar} ${styles.text}`} />
            </div>
            <div className={`${styles.bar} ${styles.aside}`} />
          </div>
        ) : (
          <div
            key={i}
            className={`${styles.bar} ${styles[shape]}`}
            style={width ? { width } : undefined}
          />
        ),
      )}
    </div>
  );
}
