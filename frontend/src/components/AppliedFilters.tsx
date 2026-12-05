import { X } from 'lucide-react';
import styles from './AppliedFilters.module.css';

export interface AppliedChip {
  id: string;
  label: string;
  onRemove: () => void;
}

/** `[Label: value ×]` chips above results, plus "Clear all" (DESIGN.md §7.2). */
export function AppliedFilters({
  chips,
  onClearAll,
}: {
  
  chips: AppliedChip[];
  onClearAll: () => void;
}) {
  if (chips.length === 0) return null;
  return (
    <div className={styles.bar}>
      <span className={styles.label}>Applied:</span>
      <ul className={styles.list} role="list">
        {chips.map((chip) => (
          <li key={chip.id}>
            <button
              type="button"
              className={styles.chip}
              onClick={chip.onRemove}
              aria-label={`Remove ${chip.label}`}
            >
              {chip.label}
              <X aria-hidden="true" className={styles.icon} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={styles.clear} onClick={onClearAll}>
        Clear all
      </button>
    </div>
  );
}
