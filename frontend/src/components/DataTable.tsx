import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode, TdHTMLAttributes } from 'react';
import styles from './DataTable.module.css';

export interface DataTableColumn {
  label: string;
  numeric?: boolean;
  /** Sortable columns get a button and `aria-sort`. */
  sort?: { direction: 'ascending' | 'descending' | 'none'; onToggle: () => void };
}

export interface DataTableProps {
  caption: string;
  columns: DataTableColumn[];
  children: ReactNode;
  /** Admin density: 36 px rows (DESIGN.md §13). */
  dense?: boolean;
  busy?: boolean;
}

/**
 * Account and admin tables (DESIGN.md §13–14): sticky header, right-aligned tabular numbers,
 * sortable headers with `aria-sort`, horizontal scrolling inside its own box on small screens.
 */
export function DataTable({
  caption,
  columns,
  children,
  dense = false,
  busy = false,
}: DataTableProps) {
  return (
    <div className={styles.wrap} aria-busy={busy || undefined}>
      <table className={dense ? `${styles.table} ${styles.dense}` : styles.table}>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.label}
                scope="col"
                className={c.numeric ? `${styles.th} ${styles.num}` : styles.th}
                aria-sort={c.sort?.direction}
              >
                {c.sort ? (
                  <button type="button" className={styles.sortButton} onClick={c.sort.onToggle}>
                    {c.label}
                    {c.sort.direction === 'ascending' && (
                      <ArrowUp aria-hidden="true" className={styles.sortIcon} />
                    )}
                    {c.sort.direction === 'descending' && (
                      <ArrowDown aria-hidden="true" className={styles.sortIcon} />
                    )}
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export interface CellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
}

/** A body cell; `numeric` right-aligns tabular figures. */
export function Cell({ numeric = false, className, ...rest }: CellProps) {
  return (
    <td
      className={[styles.td, numeric ? styles.num : '', className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
}

/** A body row with the hover tint. */
export function Row({ children }: { children: ReactNode }) {
  return <tr className={styles.tr}>{children}</tr>;
}
