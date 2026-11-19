import type { BrandRef, CategorySlug, ProductSummary } from './catalog';

/** `GET /api/search/suggest` response (F-11). */
export interface SuggestDto {
  products: Pick<
    ProductSummary,
    'id' | 'displayName' | 'category' | 'price' | 'availability' | 'imageUrl'
  >[];
  categories: { slug: CategorySlug; name: string; count: number }[];
  brands: (BrandRef & { count: number })[];
}
