import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { SuggestDto } from '@bha/shared';
import { apiGet } from './apiClient';
import { queryKeys } from './queryKeys';

/** Search suggestions; stale requests are aborted through the query signal. */
export function useSuggest(q: string, category?: string) {
  const term = q.trim();
  return useQuery<SuggestDto>({
    queryKey: queryKeys.suggest(term, category),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ q: term });
      if (category) params.set('category', category);
      return apiGet<SuggestDto>(`/search/suggest?${params}`, signal).then((r) => r.data);
    },
    enabled: term.length >= 2,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}
