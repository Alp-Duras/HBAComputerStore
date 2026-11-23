import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import styles from './Radio.module.css';

export interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  /** Secondary text under the label (an address, a price). */
  detail?: ReactNode;
}

/** A labelled native radio; the whole row is the click target. Forwards its ref for forms. */
export const Radio = forwardRef<HTMLInputElement, RadioProps>(function Radio(
  { label, detail, className, ...rest },
  ref,
) {
  return (
    <label className={[styles.row, className].filter(Boolean).join(' ')}>
      <input ref={ref} type="radio" className={styles.input} {...rest} />
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
    </label>
  );
});
