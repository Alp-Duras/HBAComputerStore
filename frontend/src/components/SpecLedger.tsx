import { specLabel, type SpecValue } from '@bha/shared';
import styles from './SpecLedger.module.css';

/**
 * Splits "4.7 GHz" into value and unit columns only when the text is exactly "<value> <unit>";
 * otherwise the text is shown whole. The stored text is never reformatted.
 */
export function splitSpec(spec: Pick<SpecValue, 'valueText' | 'unit'>): {
  value: string;
  unit: string | null;
} {
  if (spec.unit && spec.valueText.endsWith(` ${spec.unit}`)) {
    return { value: spec.valueText.slice(0, -(spec.unit.length + 1)), unit: spec.unit };
  }
  return { value: spec.valueText, unit: null };
}

export interface MiniLedgerProps {
  specs: SpecValue[];
}

/** Key specs as label/value pairs in fixed columns (listing rows and cards). */
export function MiniLedger({ specs }: MiniLedgerProps) {
  if (specs.length === 0) return null;
  return (
    <dl className={styles.mini}>
      {specs.map((s) => (
        <div key={s.label} className={styles.miniPair}>
          <dt className={styles.miniLabel}>{s.label}</dt>
          <dd className={styles.miniValue}>{s.valueText}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface SpecTableProps {
  specs: SpecValue[];
  missing: string[];
  caption: string;
}

/** The datasheet-style spec ledger (DESIGN.md §8): label | value | unit, "Not listed" when absent. */
export function SpecTable({ specs, missing, caption }: SpecTableProps) {
  return (
    <table className={styles.table}>
      <caption className="visually-hidden">{caption}</caption>
      <tbody>
        {specs.map((s) => {
          const { value, unit } = splitSpec(s);
          return (
            <tr key={s.name ?? s.label} className={styles.row}>
              <th scope="row" className={styles.label}>
                {s.label}
              </th>
              {unit ? (
                <>
                  <td className={`${styles.value} ${styles.numeric}`}>{value}</td>
                  <td className={styles.unit}>{unit}</td>
                </>
              ) : (
                <td className={styles.value} colSpan={2}>
                  {value}
                </td>
              )}
            </tr>
          );
        })}
        {missing.map((name) => (
          <tr key={name} className={styles.row}>
            <th scope="row" className={styles.label}>
              {specLabel(name)}
            </th>
            <td className={`${styles.value} ${styles.missing}`} colSpan={2}>
              Not listed
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
