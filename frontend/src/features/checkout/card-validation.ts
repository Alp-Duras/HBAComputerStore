import { cardExpiryProblem, type CardBrand } from '@bha/shared';

/*
 * Browser-only card checks (ADR-028). The full number and CVV are validated here and never leave
 * the browser: callers send only brand, last 4, expiry and holder name. These checks confirm the
 * number's format, not that a card is real, active or approved.
 */

/** Removes spaces and hyphens; returns null if anything other than digits remains. */
export function cardDigits(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '');
  return /^\d*$/.test(digits) ? digits : null;
}

/** The Luhn (mod 10) checksum. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Brand from the number's prefix: Visa 4, Mastercard 51–55 or 2221–2720, Amex 34/37. */
export function detectBrand(digits: string): CardBrand {
  if (/^4/.test(digits)) return 'visa';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^5[1-5]/.test(digits)) return 'mastercard';
  const four = Number(digits.slice(0, 4));
  if (digits.length >= 4 && four >= 2221 && four <= 2720) return 'mastercard';
  return 'other';
}

export const BRAND_LABELS: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  other: 'Card',
};

/** Groups digits for display: 4-6-5 for Amex, otherwise blocks of 4. */
export function formatCardNumber(digits: string): string {
  if (detectBrand(digits) === 'amex') {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)]
      .filter(Boolean)
      .join(' ');
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export type CardNumberResult =
  { ok: true; brand: CardBrand; last4: string } | { ok: false; message: string };

/** 12–19 digits passing Luhn. */
export function validateCardNumber(raw: string): CardNumberResult {
  const digits = cardDigits(raw);
  if (!digits) return { ok: false, message: 'Enter a valid card number.' };
  if (digits.length === 0) return { ok: false, message: 'Enter the card number.' };
  if (digits.length < 12 || digits.length > 19 || !luhnValid(digits)) {
    return { ok: false, message: 'Enter a valid card number.' };
  }
  return { ok: true, brand: detectBrand(digits), last4: digits.slice(-4) };
}

export type ExpiryResult =
  { ok: true; expMonth: number; expYear: number } | { ok: false; message: string };

/** Parses `MM/YY` (or `MM/YYYY`); the month must not be in the past, at most 20 years ahead. */
export function validateExpiry(raw: string, now: Date = new Date()): ExpiryResult {
  const match = /^\s*(\d{1,2})\s*\/\s*(\d{2}|\d{4})\s*$/.exec(raw);
  if (!match) return { ok: false, message: 'Enter a valid expiry date.' };
  const expMonth = Number(match[1]);
  const expYear = match[2]!.length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  const problem = cardExpiryProblem(expMonth, expYear, now);
  if (problem === 'expired') return { ok: false, message: 'This card has expired.' };
  if (problem) return { ok: false, message: 'Enter a valid expiry date.' };
  return { ok: true, expMonth, expYear };
}

/** 3 digits, or 4 for American Express. */
export function validateCvv(raw: string, brand: CardBrand): string | null {
  const length = brand === 'amex' ? 4 : 3;
  return new RegExp(`^\\d{${length}}$`).test(raw.trim())
    ? null
    : `Enter the ${length}-digit security code.`;
}

export interface TestCard {
  brand: string;
  number: string;
  /** An example security code of the right length for the brand. */
  cvv: string;
  declined: boolean;
}

/**
 * Public test numbers for this demonstration (ADR-028, DESIGN.md §11). All pass Luhn. Discover
 * and JCB are accepted but saved under the generic "Card" brand. The simulated payment always
 * declines a card ending in 0002.
 */
export const TEST_CARDS: readonly TestCard[] = [
  { brand: 'Visa', number: '4242 4242 4242 4242', cvv: '123', declined: false },
  { brand: 'Visa', number: '4012 8888 8888 1881', cvv: '123', declined: false },
  { brand: 'Mastercard', number: '5555 5555 5555 4444', cvv: '123', declined: false },
  { brand: 'Mastercard', number: '2223 0031 2200 3222', cvv: '123', declined: false },
  { brand: 'American Express', number: '3782 822463 10005', cvv: '1234', declined: false },
  { brand: 'American Express', number: '3714 496353 98431', cvv: '1234', declined: false },
  { brand: 'Discover', number: '6011 1111 1111 1117', cvv: '123', declined: false },
  { brand: 'JCB', number: '3566 0020 2036 0505', cvv: '123', declined: false },
  { brand: 'Visa', number: '4000 0000 0000 0002', cvv: '123', declined: true },
];

/** A valid example expiry for the test cards: this month, three years ahead, as `MM/YY`. */
export function testCardExpiry(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${month}/${String((now.getFullYear() + 3) % 100).padStart(2, '0')}`;
}
