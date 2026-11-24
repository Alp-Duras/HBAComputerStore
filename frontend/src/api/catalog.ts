import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type {
  BrandDetailDto,
  BrandDto,
  CategoryDto,
  ProductDetail,
  ProductListMeta,
  ProductSummary,
} from '@bha/shared';
import { apiGet } from './apiClient';
import { queryKeys } from './queryKeys';

const FIVE_MINUTES = 5 * 60 * 1000;

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => apiGet<CategoryDto[]>('/categories', signal).then((r) => r.data),
    staleTime: FIVE_MINUTES,
  });
}

export function useBrands(category?: string) {
  return useQuery({
    queryKey: queryKeys.brands(category),
    queryFn: ({ signal }) =>
      apiGet<BrandDto[]>(category ? `/brands?category=${category}` : '/brands', signal).then(
        (r) => r.data,
      ),
    staleTime: FIVE_MINUTES,
  });
}

export function useBrand(id: number) {
  return useQuery({
    queryKey: queryKeys.brand(id),
    queryFn: ({ signal }) => apiGet<BrandDetailDto>(`/brands/${id}`, signal).then((r) => r.data),
    staleTime: FIVE_MINUTES,
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** Product listing for an API query string (already serialised from the URL state). */
export function useProducts(search: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.products(search),
    queryFn: ({ signal }) =>
      apiGet<ProductSummary[], ProductListMeta>(`/products?${search}`, signal),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

export function useProduct(id: number) {
  return useQuery({
    queryKey: queryKeys.product(id),
    queryFn: ({ signal }) => apiGet<ProductDetail>(`/products/${id}`, signal).then((r) => r.data),
    enabled: Number.isInteger(id) && id > 0,
  });
}
