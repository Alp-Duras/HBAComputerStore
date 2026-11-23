/** URL-safe slug for readable product paths. The id is authoritative; the slug is cosmetic. */
export function slugify(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'part'
  );
}

export function productPath(product: { id: number; displayName: string }): string {
  return `/p/${product.id}/${slugify(product.displayName)}`;
}

/** Listing URL parameters that the API understands (the URL is the source of truth, F-04). */
const LISTING_PARAMS = new Set([
  'q',
  'brand',
  'availability',
  'stock',
  'minPrice',
  'maxPrice',
  'sort',
  'page',
  'pageSize',
]);

/** Builds the `/api/products` query string from the page URL plus route-level fixed filters. */
export function toApiSearch(
  urlParams: URLSearchParams,
  fixed: Record<string, string | undefined>,
): string {
  const api = new URLSearchParams();
  for (const [key, value] of Object.entries(fixed)) if (value !== undefined) api.set(key, value);
  for (const [key, value] of urlParams) {
    if (key in fixed) continue;
    if (LISTING_PARAMS.has(key) || key.startsWith('f_') || key.startsWith('r_'))
      api.append(key, value);
  }
  api.sort();
  return api.toString();
}
