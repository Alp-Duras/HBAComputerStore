import type { CadMoney, EurMoney } from './money';
import type { ProvinceCode } from './provinces';

export type PriceBasis = 'catalog_converted' | 'store_set';

/** A product's customer-facing CAD price and where it comes from (ADR-027). */
export interface PriceDto {
  amount: CadMoney;
  basis: PriceBasis;
  /** EUR source price; present on detail, cart and order lines for catalog_converted, otherwise null. */
  source?: EurMoney | null;
}

/** Informational description of the immutable setup snapshot. Never a runtime input. */
export interface ConversionSnapshotDto {
  rate: '1.578500';
  sourceLabel: string;
  sourceReference?: string | null;
  effectiveDate: string;
}

export const CONVERSION_SNAPSHOT: ConversionSnapshotDto = {
  rate: '1.578500',
  sourceLabel: 'Bank of Canada daily exchange rates',
  sourceReference: 'https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/',
  effectiveDate: '2026-10-21',
};

export type TaxCode = 'GST' | 'HST' | 'PST' | 'QST' | 'RST';

export interface TaxLineDto {
  code: TaxCode;
  label: string;
  ratePercent: string;
  taxableBase: CadMoney;
  amount: CadMoney;
}

export const SHIPPING_METHODS = ['regular', 'express'] as const;
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

export interface TotalsDto {
  subtotal: CadMoney;
  /** 0 until a discounts feature exists; the UI hides it when 0. */
  discount: CadMoney;
  shippingMethod: ShippingMethod;
  shipping: CadMoney;
  /** null: taxes are not computable until a province is chosen. */
  province: ProvinceCode | null;
  taxLines: TaxLineDto[];
  tax: CadMoney;
  total: CadMoney;
  taxRatesVersion: string;
}

export interface CartTotalsDto extends TotalsDto {
  freeShippingThreshold: CadMoney;
  amountToFreeShipping: CadMoney;
}
