import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import type { CardBrand, CardMetadataInput } from '@bha/shared';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import {
  BRAND_LABELS,
  cardDigits,
  detectBrand,
  formatCardNumber,
  TEST_CARDS,
  testCardExpiry,
  type TestCard,
  validateCardNumber,
  validateCvv,
  validateExpiry,
} from './card-validation';
import styles from './CardForm.module.css';

export interface CardFormHandle {
  /**
   * Validates every field in the browser. On success returns only the metadata that may be sent
   * (brand, last 4, expiry, holder name) and clears the number and CVV; otherwise shows the
   * errors, focuses the first invalid field and returns null.
   */
  collect(): CardMetadataInput | null;
  /** Empties the number and CVV fields (after a decline, cancel or unmount). */
  clearSensitive(): void;
}

export interface CardFormProps {
  /** Prefix for field ids, so two forms can share a page. */
  idPrefix?: string;
  defaultHolderName?: string;
  /** The demonstration note; checkout shows it once at the top of the payment step instead. */
  showNote?: boolean;
}

/** The demonstration-payment note (R-77, DESIGN.md §11). */
export function DemoPaymentNote() {
  return (
    <Banner tone="info" title="Demonstration payment system.">
      No real payment is processed and no money is charged. Card numbers and security codes are
      checked in your browser and never sent to our servers. A production store would use a secure
      payment processor such as Stripe.
    </Banner>
  );
}

type Field = 'number' | 'holderName' | 'expiry' | 'cvv';

/**
 * Card entry for the simulated payment (ADR-028, DESIGN.md §11). The number and CVV live only in
 * these uncontrolled inputs: never in React state, query caches, storage, the URL or logs.
 */
export const CardForm = forwardRef<CardFormHandle, CardFormProps>(function CardForm(
  { idPrefix = 'card', defaultHolderName = '', showNote = true },
  ref,
) {
  const numberRef = useRef<HTMLInputElement>(null);
  const holderRef = useRef<HTMLInputElement>(null);
  const expiryRef = useRef<HTMLInputElement>(null);
  const cvvRef = useRef<HTMLInputElement>(null);
  const [brand, setBrand] = useState<CardBrand | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  // Open by default so testers see the example cards without hunting for them.
  const [showTestCards, setShowTestCards] = useState(true);
  const testCardsId = useId();

  const clearSensitive = () => {
    if (numberRef.current) numberRef.current.value = '';
    if (cvvRef.current) cvvRef.current.value = '';
    setBrand(null);
  };

  // Clear on unmount as well (the inputs disappear, but be explicit about it).
  useEffect(() => {
    const number = numberRef.current;
    const cvv = cvvRef.current;
    return () => {
      if (number) number.value = '';
      if (cvv) cvv.value = '';
    };
  }, []);

  const check = (field: Field): string | undefined => {
    const number = numberRef.current?.value ?? '';
    switch (field) {
      case 'number': {
        const r = validateCardNumber(number);
        return r.ok ? undefined : r.message;
      }
      case 'holderName': {
        const v = holderRef.current?.value.trim() ?? '';
        return v.length >= 2 && v.length <= 80 ? undefined : 'Enter the name on the card.';
      }
      case 'expiry': {
        const r = validateExpiry(expiryRef.current?.value ?? '');
        return r.ok ? undefined : r.message;
      }
      case 'cvv':
        return (
          validateCvv(cvvRef.current?.value ?? '', detectBrand(cardDigits(number) ?? '')) ??
          undefined
        );
    }
  };

  const onBlur = (field: Field) => () => {
    setErrors((prev) => ({ ...prev, [field]: check(field) }));
  };

  useImperativeHandle(ref, () => ({
    collect() {
      const fields: Field[] = ['number', 'holderName', 'expiry', 'cvv'];
      const next: Partial<Record<Field, string>> = {};
      for (const f of fields) next[f] = check(f);
      setErrors(next);
      const firstInvalid = fields.find((f) => next[f]);
      if (firstInvalid) {
        const refs = { number: numberRef, holderName: holderRef, expiry: expiryRef, cvv: cvvRef };
        refs[firstInvalid].current?.focus();
        return null;
      }
      const number = validateCardNumber(numberRef.current!.value);
      const expiry = validateExpiry(expiryRef.current!.value);
      if (!number.ok || !expiry.ok) return null;
      const metadata: CardMetadataInput = {
        brand: number.brand,
        last4: number.last4,
        expMonth: expiry.expMonth,
        expYear: expiry.expYear,
        holderName: holderRef.current!.value.trim(),
      };
      clearSensitive();
      return metadata;
    },
    clearSensitive,
  }));

  const onNumberInput = () => {
    const input = numberRef.current;
    if (!input) return;
    const digits = cardDigits(input.value);
    if (digits === null) return;
    const clipped = digits.slice(0, 19);
    input.value = formatCardNumber(clipped);
    setBrand(clipped.length >= 2 ? detectBrand(clipped) : null);
  };

  /** Fills the number plus an example expiry and CVV, so a tester can place the order at once. */
  const fillTestCard = (card: TestCard) => {
    if (!numberRef.current) return;
    numberRef.current.value = card.number;
    onNumberInput();
    if (expiryRef.current) expiryRef.current.value = testCardExpiry();
    if (cvvRef.current) cvvRef.current.value = card.cvv;
    setErrors((prev) => ({ ...prev, number: undefined, expiry: undefined, cvv: undefined }));
    numberRef.current.focus();
  };

  return (
    <div className={styles.form}>
      {showNote && <DemoPaymentNote />}
      <TextField
        ref={numberRef}
        id={`${idPrefix}-number`}
        label="Card number"
        inputMode="numeric"
        autoComplete="cc-number"
        maxLength={23}
        helper="We only check the number's format. This doesn't confirm the card is real, active or approved."
        suffix={brand ? BRAND_LABELS[brand] : undefined}
        error={errors.number}
        onInput={onNumberInput}
        onBlur={onBlur('number')}
      />
      <TextField
        ref={holderRef}
        id={`${idPrefix}-holderName`}
        label="Name on card"
        autoComplete="cc-name"
        defaultValue={defaultHolderName}
        maxLength={80}
        error={errors.holderName}
        onBlur={onBlur('holderName')}
      />
      <div className={styles.row}>
        <TextField
          ref={expiryRef}
          id={`${idPrefix}-expiry`}
          label="Expiry"
          placeholder="MM/YY"
          inputMode="numeric"
          autoComplete="cc-exp"
          maxLength={7}
          helper="MM/YY"
          error={errors.expiry}
          onBlur={onBlur('expiry')}
        />
        <TextField
          ref={cvvRef}
          id={`${idPrefix}-cvv`}
          label="Security code (CVV)"
          inputMode="numeric"
          autoComplete="cc-csc"
          maxLength={4}
          helper={brand === 'amex' ? '4 digits on the front' : '3 digits on the back'}
          error={errors.cvv}
          onBlur={onBlur('cvv')}
        />
      </div>
      <div className={styles.testCards}>
        <Button
          variant="tertiary"
          aria-expanded={showTestCards}
          aria-controls={testCardsId}
          onClick={() => setShowTestCards((v) => !v)}
        >
          Test cards for this demo
        </Button>
        {showTestCards && (
          <div id={testCardsId} className={styles.testPanel}>
            <p className={styles.testNote}>
              Use fills the number, an example expiry and a security code. Any future expiry and
              any security code of the right length also work. Every 3rd payment is declined on
              purpose to show the decline message; place the order again to continue.
            </p>
            <ul className={styles.testList} role="list">
              {TEST_CARDS.map((card) => (
                <li key={card.number} className={styles.testItem}>
                  <span className={styles.testLabel}>{card.brand}</span>
                  <span className={styles.testNumber}>{card.number}</span>
                  <span className={styles.testCvv}>CVV {card.cvv}</span>
                  <span className={card.declined ? styles.testDeclined : styles.testResult}>
                    {card.declined ? 'Always declined' : 'Approved'}
                  </span>
                  <Button
                    size="sm"
                    className={styles.testUse}
                    onClick={() => fillTestCard(card)}
                    aria-label={`Use the ${card.brand} test card ${card.number}${card.declined ? ', always declined' : ''}`}
                  >
                    Use
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
});
