/** Currency codes. EUR appears only in explicit source-price fields (ADR-027). */
export type CurrencyCode = 'CAD' | 'EUR';

export interface Money {
  cents: number;
  currency: CurrencyCode;
}

export interface CadMoney {
  cents: number;
  currency: 'CAD';
}

export interface EurMoney {
  cents: number;
  currency: 'EUR';
}

/** Builds a CAD money value from integer cents. */
export function cad(cents: number): CadMoney {
  return { cents, currency: 'CAD' };
}

const formatters: Record<CurrencyCode, Intl.NumberFormat> = {
  CAD: new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }),
  // Only used for the explicit "Converted once from €…" source line.
  EUR: new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'EUR',
    currencyDisplay: 'narrowSymbol',
  }),
};

/** Formats integer minor units for display ("$1,234.56"). Formatting only: never converts. */
export function formatMoney(money: Money): string {
  return formatters[money.currency].format(money.cents / 100);
}
