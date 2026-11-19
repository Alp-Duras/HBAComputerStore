import type { CategorySlug, SuggestDto } from '@bha/shared';
import type { ProductDao } from '../../dao/product-dao';
import type { SearchDao } from '../../dao/search-dao';
import type { CatalogService } from '../catalog/catalog-service';
import { toFtsMatch } from './fts-query';

const EMPTY: SuggestDto = { products: [], categories: [], brands: [] };

/** Search suggestions (F-11): up to 8 products and up to 3 category or brand shortcuts. */
export class SearchService {
  constructor(
    private readonly search: SearchDao,
    private readonly products: ProductDao,
    private readonly catalog: CatalogService,
  ) {}

  /** The sanitised FTS expression for a listing query, or undefined when nothing is searchable. */
  toMatch(q: string): string | undefined {
    return toFtsMatch(q);
  }

  suggest(q: string, category?: CategorySlug): SuggestDto {
    const match = toFtsMatch(q);
    if (!match) return EMPTY;
    const ids = this.search.topProductIds(match, 8, category);
    const byId = new Map(this.products.findByIds(ids).map((item) => [item.id, item]));
    const ordered = ids.map((id) => byId.get(id)).filter((item) => item !== undefined);
    const products = this.catalog.summaries(ordered).map((p) => ({
      id: p.id,
      displayName: p.displayName,
      category: p.category,
      price: p.price,
      availability: p.availability,
      imageUrl: p.imageUrl,
    }));
    const categories = category ? [] : this.search.topCategories(match, 2);
    const brands = this.search.topBrands(match, 3 - categories.length);
    return { products, categories, brands };
  }
}
