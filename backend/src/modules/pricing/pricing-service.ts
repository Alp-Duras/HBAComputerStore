import { CONVERSION_SNAPSHOT, type ConversionSnapshotDto, type PriceDto } from '@bha/shared';
import type { CatalogItem } from '../../dao/product-dao';

/**
 * Runtime price selection (ADR-027): the effective CAD price is already chosen by
 * `v_catalog_items` (store-set ▸ fixed catalog snapshot ▸ none). This service only maps it to
 * DTOs. It never converts currency.
 */
export class PricingService {
  /** `PriceDto` for a product, or null when it has no effective price. */
  priceOf(item: CatalogItem, options: { includeSource?: boolean } = {}): PriceDto | null {
    if (item.priceCadCents === null || item.priceBasis === null) return null;
    const dto: PriceDto = {
      amount: { cents: item.priceCadCents, currency: 'CAD' },
      basis: item.priceBasis,
    };
    if (options.includeSource) {
      dto.source =
        item.priceBasis === 'catalog_converted' && item.sourcePriceEurCents !== null
          ? { cents: item.sourcePriceEurCents, currency: 'EUR' }
          : null;
    }
    return dto;
  }

  /** The informational fixed snapshot description, only for converted catalog prices. */
  conversionSnapshotFor(item: CatalogItem): ConversionSnapshotDto | null {
    return item.priceBasis === 'catalog_converted' ? CONVERSION_SNAPSHOT : null;
  }
}
