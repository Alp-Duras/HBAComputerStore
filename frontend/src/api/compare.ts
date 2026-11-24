import { useQuery } from '@tanstack/react-query';
import type { CompareDto } from '@bha/shared';
import { apiGet } from './apiClient';
import { queryKeys } from './queryKeys';

/** `GET /api/compare?ids=` for 2–4 product ids (F-12). */
export function useCompare(ids: number[]) {
  const key = ids.join(',');
  return useQuery({
    queryKey: queryKeys.compare(key),
    queryFn: ({ signal }) => apiGet<CompareDto>(`/compare?ids=${key}`, signal).then((r) => r.data),
    enabled: ids.length >= 2,
  });
}
