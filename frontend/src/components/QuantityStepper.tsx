import { Minus, Plus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import styles from './QuantityStepper.module.css';

export interface QuantityStepperProps {
  value: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  /** Visually hidden label (cart lines name the product instead). */
  hideLabel?: boolean;
  disabled?: boolean;
  describedBy?: string;
}

/** − [n] + with a typed field; the value stays within 1..max (DESIGN.md §14). */
export function QuantityStepper({
  value,
  max,
  onChange,
  label,
  hideLabel,
  disabled,
  describedBy,
}: QuantityStepperProps) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const upper = Math.max(1, max);
  const commit = (n: number) => {
    const clamped = Math.min(upper, Math.max(1, Math.trunc(n)));
    setText(String(clamped));
    if (clamped !== value) onChange(clamped);
  };
  return (
    <div className={styles.wrapper}>
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : styles.label}>
        {label}
      </label>
      <div className={styles.stepper}>
        <button
          type="button"
          className={styles.button}
          aria-label="Decrease quantity"
          disabled={disabled || value <= 1}
          onClick={() => commit(value - 1)}
        >
          <Minus aria-hidden="true" className={styles.icon} />
        </button>
        <input
          id={id}
          className={styles.input}
          inputMode="numeric"
          pattern="[0-9]*"
          value={text}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
          onBlur={() => commit(Number(text) || 1)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(Number(text) || 1);
          }}
        />
        <button
          type="button"
          className={styles.button}
          aria-label="Increase quantity"
          disabled={disabled || value >= upper}
          onClick={() => commit(value + 1)}
        >
          <Plus aria-hidden="true" className={styles.icon} />
        </button>
      </div>
    </div>
  );
}
