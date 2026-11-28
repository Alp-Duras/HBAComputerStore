import { useEffect, useId, useRef, useState } from 'react';
import { formatBound } from '../lib/facet-format';
import styles from './RangeFacet.module.css';

export interface RangeValue {
  min?: number;
  max?: number;
}


export interface RangeFacetProps {
  name: string;
  unit: string | null;
  /** Bounds of the available values (placeholders). */
  bounds: { min: number | null; max: number | null };
  value: RangeValue;
  /** Debounced; null clears the range. */
  onChange: (value: RangeValue | null) => void;
  chips?: { label: string; value: RangeValue }[];
  /** Text under the inputs, for example partial coverage. */
  note?: string | null;
  /** Prefix shown inside the inputs ("$" for prices). */
  prefix?: string;
}

const toText = (n: number | undefined) => (n === undefined ? '' : String(n));

function parse(text: string): number | undefined | 'invalid' {
  const t = text.trim();
  if (t === '') return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : 'invalid';
}

/** Min and max inputs plus quick chips. No slider as the only control (DQ-19). */
export function RangeFacet({
  name,
  unit,
  bounds,
  value,
  onChange,
  chips = [],
  note,
  prefix,
}: RangeFacetProps) {
  const id = useId();
  const [minText, setMinText] = useState(toText(value.min));
  const [maxText, setMaxText] = useState(toText(value.max));
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  // Follow URL changes (chips, Clear all, back/forward).
  useEffect(() => {
    setMinText(toText(value.min));
    setMaxText(toText(value.max));
  }, [value.min, value.max]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const schedule = (nextMin: string, nextMax: string) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const min = parse(nextMin);
      const max = parse(nextMax);
      if (min === 'invalid' || max === 'invalid') {
        setError('Enter a number of 0 or more.');
        return;
      }
      if (min !== undefined && max !== undefined && min > max) {
        setError('The minimum must not exceed the maximum.');
        return;
      }
      setError(null);
      if (min === value.min && max === value.max) return;
      onChange(
        min === undefined && max === undefined
          ? null
          : { ...(min !== undefined && { min }), ...(max !== undefined && { max }) },
      );
    }, 300);
  };

  const unitLabel = unit ? ` (${unit})` : '';
  return (
    <div className={styles.range}>
      <div className={styles.inputs}>
        <label className={styles.field} htmlFor={`${id}-min`}>
          <span className={styles.label}>Min{unitLabel}</span>
          <span className={styles.control}>
            {prefix && <span className={styles.prefix}>{prefix}</span>}
            <input
              id={`${id}-min`}
              className={styles.input}
              inputMode="decimal"
              value={minText}
              placeholder={bounds.min !== null ? formatBound(bounds.min) : ''}
              aria-describedby={error ? `${id}-error` : undefined}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setMinText(e.target.value);
                schedule(e.target.value, maxText);
              }}
            />
          </span>
        </label>
        <label className={styles.field} htmlFor={`${id}-max`}>
          <span className={styles.label}>Max{unitLabel}</span>
          <span className={styles.control}>
            {prefix && <span className={styles.prefix}>{prefix}</span>}
            <input
              id={`${id}-max`}
              className={styles.input}
              inputMode="decimal"
              value={maxText}
              placeholder={bounds.max !== null ? formatBound(bounds.max) : ''}
              aria-describedby={error ? `${id}-error` : undefined}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setMaxText(e.target.value);
                schedule(minText, e.target.value);
              }}
            />
          </span>
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} className={styles.error} role="alert">
          {error}
        </p>
      )}
      {chips.length > 0 && (
        <ul className={styles.chips} role="list" aria-label={`${name} shortcuts`}>
          {chips.map((chip) => {
            const active = chip.value.min === value.min && chip.value.max === value.max;
            return (
              <li key={chip.label}>
                <button
                  type="button"
                  className={styles.chip}
                  aria-pressed={active}
                  onClick={() => onChange(active ? null : chip.value)}
                >
                  {chip.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {note && <p className={styles.note}>{note}</p>}
    </div>
  );
}
