import { useQuery } from '@tanstack/react-query';
import type { BestSellersDto, CategorySlug } from '@bha/shared';
import { apiGet } from './apiClient';
import { queryKeys } from './queryKeys';

/** `GET /api/products/best-sellers` for the home page or one category (F-19). */
export function useBestSellers(category?: CategorySlug) {
  return useQuery({
    queryKey: queryKeys.bestSellers(category),
    queryFn: ({ signal }) =>
      apiGet<BestSellersDto>(
        category ? `/products/best-sellers?category=${category}` : '/products/best-sellers',
        signal,
      ).then((r) => r.data),
    staleTime: 60_000,
  });
}
