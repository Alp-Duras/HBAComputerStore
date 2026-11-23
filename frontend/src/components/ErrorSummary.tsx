import { forwardRef } from 'react';
import styles from './ErrorSummary.module.css';

export interface ErrorSummaryItem {
  /** The id of the field the message belongs to, or null for a form-level message. */
  fieldId: string | null;
  message: string;
}

/**
 * The error summary shown at the top of a form after a failed submit (DESIGN.md §15). Each item
 * links to its field. The caller focuses the summary.
 */
export const ErrorSummary = forwardRef<
  HTMLDivElement,
  { title?: string; items: ErrorSummaryItem[] }
>(function ErrorSummary({ title = 'Check the highlighted fields.', items }, ref) {
  if (items.length === 0) return null;
  return (
    <div ref={ref} className={styles.summary} role="alert" tabIndex={-1}>
      <p className={styles.title}>{title}</p>
      <ul className={styles.list}>
        {items.map((item, i) => (
          <li key={`${item.fieldId ?? 'form'}-${i}`}>
            {item.fieldId ? (
              <a
                className={styles.link}
                href={`#${item.fieldId}`}
                onClick={(event) => {
                  event.preventDefault();
                  document.getElementById(item.fieldId!)?.focus();
                }}
              >
                {item.message}
              </a>
            ) : (
              item.message
            )}
          </li>
        ))}
      </ul>
    </div>
  );
});
