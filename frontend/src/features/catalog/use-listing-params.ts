import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

export interface ListingParams {
  params: URLSearchParams;
  /** Replaces one parameter (null removes it). Filter changes reset to page 1. */
  set: (
    key: string,
    value: string | string[] | null,
    options?: { replace?: boolean; keepPage?: boolean },
  ) => void;
  /** Applies several changes at once. */
  update: (
    mutate: (next: URLSearchParams) => void,
    options?: { replace?: boolean; keepPage?: boolean },
  ) => void;
  /** Link target for a page number, keeping the rest of the state. */
  hrefForPage: (page: number) => string;
}

/** Listing state lives in the URL (F-04): filters, sort, page and q. */
export function useListingParams(): ListingParams {
  const [params, setParams] = useSearchParams();

  const update = useCallback<ListingParams['update']>(
    (mutate, options = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutate(next);
          if (!options.keepPage) next.delete('page');
          return next;
        },
        { replace: options.replace ?? false },
      );
    },
    [setParams],
  );

  const set = useCallback<ListingParams['set']>(
    (key, value, options) => {
      update((next) => {
        next.delete(key);
        if (value === null) return;
        for (const v of Array.isArray(value) ? value : [value]) next.append(key, v);
      }, options);
    },
    [update],
  );

  const hrefForPage = useCallback(
    (page: number) => {
      const next = new URLSearchParams(params);
      if (page <= 1) next.delete('page');
      else next.set('page', String(page));
      const qs = next.toString();
      return qs ? `?${qs}` : '?';
    },
    [params],
  );

  return { params, set, update, hrefForPage };
}
