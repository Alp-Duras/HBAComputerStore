import { useState } from 'react';
import { Checkbox } from './Checkbox';
import styles from './FacetGroup.module.css';

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface FacetGroupProps {
  name: string;
  options: FacetOption[];
  selected: string[];
  onToggle: (value: string, checked: boolean) => void;
  /** Values shown before "Show all" (DESIGN.md §7.2). */
  initialCount?: number;
}

/**
 * Multi-select facet values with counts. Selected values with no matches stay visible (disabled)
 * at the bottom so they can be cleared; other zero-count values are hidden.
 */
export function FacetGroup({
  name,
  options,
  selected,
  onToggle,
  initialCount = 8,
}: FacetGroupProps) {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState('');
  const present = new Set(options.map((o) => o.value));
  const missingSelected = selected
    .filter((v) => !present.has(v))
    .map((v) => ({ value: v, label: v, count: 0 }));
  const all = [...options, ...missingSelected];
  const needle = filter.trim().toLowerCase();
  const filtered = needle ? all.filter((o) => o.label.toLowerCase().includes(needle)) : all;
  const visible = expanded ? filtered : filtered.slice(0, initialCount);

  return (
    <div className={styles.group}>
      {expanded && all.length > 12 && (
        <input
          type="search"
          className={styles.filter}
          placeholder={`Filter ${name.toLowerCase()}`}
          aria-label={`Filter ${name} values`}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      <ul className={expanded ? `${styles.list} ${styles.scroll}` : styles.list} role="list">
        {visible.map((o) => (
          <li key={o.value}>
            <Checkbox
              label={o.label}
              count={o.count}
              checked={selected.includes(o.value)}
              disabled={o.count === 0 && !selected.includes(o.value)}
              onChange={(e) => onToggle(o.value, e.target.checked)}
            />
          </li>
        ))}
      </ul>
      {all.length > initialCount && (
        <button
          type="button"
          className={styles.more}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? 'Show fewer' : `Show all ${all.length}`}
        </button>
      )}
    </div>
  );
}
