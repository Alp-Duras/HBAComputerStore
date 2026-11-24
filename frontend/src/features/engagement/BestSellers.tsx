import { CATEGORY_LABELS, type CategorySlug } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useBestSellers } from '../../api/engagement';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Disclosure } from '../../components/Disclosure';
import { ProductStrip } from '../../components/ProductStrip';
import { Skeleton } from '../../components/Skeleton';
import { inSentence } from '../../lib/text';
import { AddToCartButton } from '../cart/AddToCartButton';

export interface BestSellersProps {
  category?: CategorySlug;
  /** Category pages show the strip in a closed disclosure so the listing stays above the fold. */
  collapsible?: boolean;
}

/**
 * Best sellers from real orders (F-19). With too few orders the API says `most_rated` and the
 * strip is titled "Most popular" with its source stated; it is never called best sellers.
 */
export function BestSellers({ category, collapsible = false }: BestSellersProps) {
  const query = useBestSellers(category);
  const scope = category ? inSentence(CATEGORY_LABELS[category].plural) : null;
  const data = query.data;
  const fromSales = data?.source === 'sales';
  const title = fromSales
    ? scope
      ? `Best-selling ${scope}`
      : 'Best sellers'
    : scope
      ? `Most popular ${scope}`
      : 'Most popular parts';
  const note = fromSales
    ? `By units sold in this store over the last ${data?.windowDays ?? 30} days.`
    : 'By the number of ratings in the source catalog. This store has too few orders to rank best sellers yet.';

  if (query.isSuccess && data!.items.length === 0) return null;

  const strip = (
    <ProductStrip
      title={title}
      headingId={category ? `best-sellers-${category}` : 'best-sellers'}
      headingHidden={collapsible}
      products={data?.items ?? []}
      note={query.isSuccess ? note : undefined}
      cardAction={(p) => <AddToCartButton product={p} />}
    >
      {query.isPending ? (
        <Skeleton shape="block" />
      ) : query.isError ? (
        <Banner
          tone="danger"
          title="We couldn't load this list."
          requestId={query.error instanceof ApiError ? query.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          }
        />
      ) : undefined}
    </ProductStrip>
  );

  if (!collapsible) return strip;
  return <Disclosure title={query.isSuccess ? title : 'Popular parts'}>{strip}</Disclosure>;
}
