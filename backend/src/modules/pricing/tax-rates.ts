import type { ProvinceCode, TaxCode } from '@bha/shared';

/**
 * Versioned sales-tax table by shipping province or territory (ADR-013, R-78). Rates are integer
 * parts per million. Re-verified on 2026-10-22 against the Canada Revenue Agency GST/HST
 * calculator, which lists GST/HST and PST rates by province and Nova Scotia's change from 15% to
 * 14% HST on 2025-04-01; no later change is listed. Assignment-level calculation, not tax advice.
 */
export const TAX_RATES_VERSION = 'ca-2026-10-22';
export const TAX_RATES_AS_OF = '2026-10-22';
export const TAX_RATE_SOURCES = [
  'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/charge-collect-which-rate/calculator.html',
];

export interface TaxComponent {
  code: TaxCode;
  ratePpm: number;
}

const GST: TaxComponent = { code: 'GST', ratePpm: 50_000 };

export const TAX_RATES: Record<ProvinceCode, readonly TaxComponent[]> = {
  AB: [GST],
  NT: [GST],
  NU: [GST],
  YT: [GST],
  BC: [GST, { code: 'PST', ratePpm: 70_000 }],
  MB: [GST, { code: 'RST', ratePpm: 70_000 }],
  SK: [GST, { code: 'PST', ratePpm: 60_000 }],
  QC: [GST, { code: 'QST', ratePpm: 99_750 }],
  ON: [{ code: 'HST', ratePpm: 130_000 }],
  NB: [{ code: 'HST', ratePpm: 150_000 }],
  NL: [{ code: 'HST', ratePpm: 150_000 }],
  PE: [{ code: 'HST', ratePpm: 150_000 }],
  NS: [{ code: 'HST', ratePpm: 140_000 }],
};
