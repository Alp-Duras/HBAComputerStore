import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import styles from './Checkbox.module.css';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  /** Optional trailing count (facet values). */
  count?: number;
}

/** A labelled native checkbox; the whole row is the click target. Forwards its ref. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, count, className, ...rest },
  ref,
) {
  return (
    <label className={[styles.row, className].filter(Boolean).join(' ')}>
      <input ref={ref} type="checkbox" className={styles.input} {...rest} />
      <span className={styles.label}>{label}</span>
      {count !== undefined && <span className={styles.count}>{count.toLocaleString('en-CA')}</span>}
    </label>
  );
});
