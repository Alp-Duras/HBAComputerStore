import { forwardRef, type ReactNode } from 'react';
import styles from './Banner.module.css';

export interface BannerProps {
  tone: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  children?: ReactNode;
  /** Optional action area (Retry and similar). */
  actions?: ReactNode;
  requestId?: string | null;
  role?: 'alert' | 'status';
}

/** Page-level message (DESIGN.md §14). Errors are never toast-only. */
export const Banner = forwardRef<HTMLDivElement, BannerProps>(function Banner(
  { tone, title, children, actions, requestId, role },
  ref,
) {
  return (
    <div ref={ref} className={`${styles.banner} ${styles[tone]}`} role={role} tabIndex={-1}>
      <div className={styles.body}>
        {title && <p className={styles.title}>{title}</p>}
        {children && <div className={styles.text}>{children}</div>}
        {requestId && <p className={styles.meta}>Request id: {requestId}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
});
