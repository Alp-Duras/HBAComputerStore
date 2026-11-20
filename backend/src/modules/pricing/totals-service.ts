import {
  cad,
  type CartTotalsDto,
  type ProvinceCode,
  type ShippingMethod,
  type TaxLineDto,
  type TotalsDto,
} from '@bha/shared';
import { SHIPPING_RULES } from './shipping-rules';
import { TAX_RATES, TAX_RATES_VERSION } from './tax-rates';

/** Shipping fee for a merchandise subtotal after discounts (ADR-013, R-79). */
export class ShippingService {
  /** Fee in CAD cents. An empty cart ships nothing, so it costs nothing. */
  feeCents(subtotalAfterDiscountCents: number, method: ShippingMethod, hasItems = true): number {
    if (!hasItems || subtotalAfterDiscountCents >= SHIPPING_RULES.freeShippingThresholdCents)
      return 0;
    return SHIPPING_RULES.feesCents[method];
  }

  /** How much more merchandise gets free shipping (0 once reached). */
  amountToFreeShippingCents(subtotalAfterDiscountCents: number): number {
    return Math.max(0, SHIPPING_RULES.freeShippingThresholdCents - subtotalAfterDiscountCents);
  }
}

/** Integer half-up rounding of base × rate (ppm) to the cent. */
export function taxAmountCents(baseCents: number, ratePpm: number): number {
  return Math.floor((baseCents * ratePpm + 500_000) / 1_000_000);
}

function percent(ratePpm: number): string {
  return String(ratePpm / 10_000);
}

/** Sales tax by shipping province (ADR-013, R-78): each component computed and rounded separately. */
export class TaxService {
  readonly version = TAX_RATES_VERSION;

  /** Tax lines for a taxable base (subtotal − discounts + shipping). */
  taxLines(province: ProvinceCode, taxableBaseCents: number): TaxLineDto[] {
    return TAX_RATES[province].map((c) => ({
      code: c.code,
      label: `${c.code} (${province}) ${percent(c.ratePpm)}%`,
      ratePercent: percent(c.ratePpm),
      taxableBase: cad(taxableBaseCents),
      amount: cad(taxAmountCents(taxableBaseCents, c.ratePpm)),
    }));
  }
}

export interface TotalsInput {
  subtotalCents: number;
  hasItems: boolean;
  province: ProvinceCode | null;
  shippingMethod: ShippingMethod;
}

/**
 * The single totals calculation used by the cart estimate now and the checkout quote and order
 * in M5. Integer CAD cents only; total = subtotal − discount + shipping + tax.
 */
export class TotalsService {
  constructor(
    private readonly shipping: ShippingService,
    private readonly tax: TaxService,
  ) {}

  totals(input: TotalsInput): TotalsDto {
    const discount = 0; // reserved for a future discounts feature (DATABASE.md §6.4)
    const merchandise = input.subtotalCents - discount;
    const shipping = this.shipping.feeCents(merchandise, input.shippingMethod, input.hasItems);
    const taxLines =
      input.province && input.hasItems
        ? this.tax.taxLines(input.province, merchandise + shipping)
        : [];
    const tax = taxLines.reduce((sum, l) => sum + l.amount.cents, 0);
    return {
      subtotal: cad(input.subtotalCents),
      discount: cad(discount),
      shippingMethod: input.shippingMethod,
      shipping: cad(shipping),
      province: input.province,
      taxLines,
      tax: cad(tax),
      total: cad(merchandise + shipping + tax),
      taxRatesVersion: this.tax.version,
    };
  }

  /** Cart estimate: totals plus free-shipping progress. */
  cartTotals(input: TotalsInput): CartTotalsDto {
    return {
      ...this.totals(input),
      freeShippingThreshold: cad(SHIPPING_RULES.freeShippingThresholdCents),
      amountToFreeShipping: cad(this.shipping.amountToFreeShippingCents(input.subtotalCents)),
    };
  }
}
