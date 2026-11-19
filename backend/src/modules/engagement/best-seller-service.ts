import {
  BEST_SELLER_MIN_ORDERS,
  BEST_SELLER_WINDOW_DAYS,
  type BestSellersDto,
  type CategorySlug,
} from '@bha/shared';
import type { BestSellerDao } from '../../dao/best-seller-dao';
import type { CatalogService } from '../catalog/catalog-service';

export const DEFAULT_BEST_SELLER_LIMIT = 8;

/** Best sellers from real orders, with the honest "Most rated" fallback (F-19). */
export class BestSellerService {
  constructor(
    private readonly dao: BestSellerDao,
    private readonly catalog: CatalogService,
  ) {}

  /** Ranked summaries for the home page or one category. */
  bestSellers(category?: CategorySlug, limit = DEFAULT_BEST_SELLER_LIMIT): BestSellersDto {
    const window = BEST_SELLER_WINDOW_DAYS;
    const enoughSales = this.dao.qualifyingOrders(window, category) >= BEST_SELLER_MIN_ORDERS;
    const ids = enoughSales
      ? this.dao.topSelling(window, limit, category).map((r) => r.productId)
      : this.dao.mostRated(limit, category);
    const byId = new Map(this.catalog.itemsByIds(ids).map((item) => [item.id, item]));
    const items = ids.flatMap((id) => byId.get(id) ?? []);
    return {
      source: enoughSales ? 'sales' : 'most_rated',
      windowDays: window,
      items: this.catalog.summaries(items),
    };
  }
}
