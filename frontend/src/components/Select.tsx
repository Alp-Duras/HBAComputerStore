import { ChevronDown } from 'lucide-react';
import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import styles from './Select.module.css';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: { value: string; label: string }[];
  /** Visually inline label (toolbars); the label stays visible either way. */
  inline?: boolean;
  error?: string | undefined;
}

/** A native select with a visible label (DESIGN.md §14). Forwards its ref for form libraries. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, inline = false, error, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const errorId = `${selectId}-error`;
  return (
    <div className={[inline ? styles.inline : styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={selectId} className={styles.label}>
        {label}
      </label>
      <span className={styles.control}>
        <select
          ref={ref}
          id={selectId}
          className={error ? `${styles.select} ${styles.invalid}` : styles.select}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className={styles.chevron} aria-hidden="true" />
      </span>
      {error && (
        <span id={errorId} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
});
