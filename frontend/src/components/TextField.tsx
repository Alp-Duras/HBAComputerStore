import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import styles from './TextField.module.css';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Format hint shown under the field ("Like M5V 2T6"). */
  helper?: ReactNode;
  error?: string | undefined;
  /** Text after the label, such as "(optional)". */
  labelNote?: string;
  /** Content after the input inside the control row (a detected card brand). */
  suffix?: ReactNode;
}

/**
 * A labelled text input (DESIGN.md §14): label above, helper text, and an error linked by
 * `aria-describedby`. Forwards its ref so react-hook-form can register it.
 */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, helper, error, labelNote, suffix, id, className, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const describedBy = [helper ? helperId : '', error ? errorId : ''].filter(Boolean).join(' ');
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
        {labelNote && <span className={styles.note}> {labelNote}</span>}
      </label>
      <span className={styles.control}>
        <input
          ref={ref}
          id={inputId}
          className={error ? `${styles.input} ${styles.invalid}` : styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...rest}
        />
        {suffix && <span className={styles.suffix}>{suffix}</span>}
      </span>
      {helper && (
        <span id={helperId} className={styles.helper}>
          {helper}
        </span>
      )}
      {error && (
        <span id={errorId} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
});

export interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  helper?: ReactNode;
  error?: string | undefined;
}

/** The multi-line variant of `TextField` (review text): same label, helper and error wiring. */
export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField({ label, helper, error, id, className, ...rest }, ref) {
    const autoId = useId();
    const inputId = id ?? autoId;
    const helperId = `${inputId}-helper`;
    const errorId = `${inputId}-error`;
    const describedBy = [helper ? helperId : '', error ? errorId : ''].filter(Boolean).join(' ');
    return (
      <div className={[styles.field, className].filter(Boolean).join(' ')}>
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
        <textarea
          ref={ref}
          id={inputId}
          className={
            error
              ? `${styles.input} ${styles.textarea} ${styles.invalid}`
              : `${styles.input} ${styles.textarea}`
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...rest}
        />
        {helper && (
          <span id={helperId} className={styles.helper}>
            {helper}
          </span>
        )}
        {error && (
          <span id={errorId} className={styles.error}>
            {error}
          </span>
        )}
      </div>
    );
  },
);
