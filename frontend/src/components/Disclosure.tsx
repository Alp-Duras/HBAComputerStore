import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import styles from './Disclosure.module.css';

export interface DisclosureProps {
  title: string;
  defaultOpen?: boolean;
  /** Short text after the title (selected count). */
  badge?: string;
  children: ReactNode;
  
}


/** A filter-rail group: a button with `aria-expanded` that shows or hides its panel. */
export function Disclosure({ title, defaultOpen = false, badge, children }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <section className={styles.group}>
      <h2 className={styles.heading}>
        <button
          type="button"
          className={styles.trigger}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={styles.title}>
            {title}
            {badge && <span className={styles.badge}>{badge}</span>}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={open ? `${styles.chevron} ${styles.open}` : styles.chevron}
          />
        </button>
      </h2>
      <div id={panelId} className={styles.panel} hidden={!open}>
        {children}
      </div>
    </section>
  );
}
