import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** `YYYY-MM-DD HH:mm` in local time (DESIGN.md §13, NFR-10). */
export function formatAdminDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Admin filters live in the URL (frontend/AGENTS.md "Listing state"). `apply` replaces the given
 * keys, drops empty values and returns to page 1.
 */
export function useAdminFilters() {
  const [params, setParams] = useSearchParams();
  const apply = useCallback(
    (values: Record<string, string>) => {
      const next = new URLSearchParams(params);
      for (const [k, v] of Object.entries(values)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!('page' in values)) next.delete('page');
      setParams(next);
    },
    [params, setParams],
  );
  return { params, search: params.toString(), apply };
}

/** The current URL with another page number, for `Pagination` links. */
export function pageHref(pathname: string, params: URLSearchParams, page: number): string {
  const next = new URLSearchParams(params);
  next.set('page', String(page));
  return `${pathname}?${next.toString()}`;
}
