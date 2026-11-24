import type { ProductSummary } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useProducts } from '../../api/catalog';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { ProductStrip } from '../../components/ProductStrip';
import { Skeleton } from '../../components/Skeleton';
import { clearRecentlyViewed, useRecentlyViewed } from '../../lib/recently-viewed';
import { AddToCartButton } from '../cart/AddToCartButton';

export interface RecentlyViewedProps {
  /** Leave out the product currently on screen. */
  excludeId?: number;
}

/**
 * Recently viewed strip (F-15). Ids come from this device only; current prices and stock are
 * fetched live, and products that are gone or hidden simply drop out.
 */
export function RecentlyViewed({ excludeId }: RecentlyViewedProps) {
  const ids = useRecentlyViewed().filter((id) => id !== excludeId);
  const query = useProducts(`ids=${ids.join(',')}`, { enabled: ids.length > 0 });
  if (ids.length === 0) return null;

  const byId = new Map<number, ProductSummary>((query.data?.data ?? []).map((p) => [p.id, p]));
  const products = ids.flatMap((id) => byId.get(id) ?? []);
  if (query.isSuccess && products.length === 0) return null;

  return (
    <ProductStrip
      title="Recently viewed"
      headingId="recently-viewed-title"
      products={products}
      note="Kept on this device only."
      headerAction={
        <Button size="sm" variant="tertiary" onClick={clearRecentlyViewed}>
          Clear
        </Button>
      }
      cardAction={(p) => <AddToCartButton product={p} />}
    >
      {query.isPending ? (
        <Skeleton shape="block" />
      ) : query.isError ? (
        <Banner
          tone="danger"
          title="We couldn't load your recently viewed parts."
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
}
