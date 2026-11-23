import styles from './Wordmark.module.css';

/** "BHA" in a white-outlined square with the amber pin-1 notch, then "Computer Parts" (DESIGN.md §3). */
export function Wordmark() {
  return (
    <span className={styles.mark}>
      <span className={styles.chip}>
        <span className={styles.notch} aria-hidden="true" />
        BHA
      </span>
      <span className={styles.rest}>Computer Parts</span>
    </span>
  );
}
