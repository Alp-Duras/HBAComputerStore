import { Link, useSearchParams } from 'react-router';
import { formatMoney } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useOrders } from '../../api/checkout';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Cell, DataTable, Row } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { Pagination } from '../../components/Pagination';
import { Skeleton } from '../../components/Skeleton';
import { usePageTitle } from '../../lib/use-page-title';
import styles from './AccountPage.module.css';

export const STATUS_LABELS = {
  paid: 'Paid',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
} as const;

/** `/account/orders`: purchase history, newest first, with the CAD totals charged (R-13). */
export function OrdersPage() {
  usePageTitle('Orders');
  const [params] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const orders = useOrders(page);

  return (
    <>
      <h1 className={styles.title}>Orders</h1>
      {orders.isPending && <Skeleton shape="block" count={4} />}
      {orders.isError && (
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load your orders."
          requestId={orders.error instanceof ApiError ? orders.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void orders.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {orders.data && orders.data.data.length === 0 && (
        <EmptyState title="No orders yet" actions={<Link to="/c/all">Browse parts</Link>}>
          Orders you place appear here with the amounts charged.
        </EmptyState>
      )}
      {orders.data && orders.data.data.length > 0 && (
        <>
          <DataTable
            caption="Your orders"
            busy={orders.isFetching}
            columns={[
              { label: 'Order' },
              { label: 'Date' },
              { label: 'Items', numeric: true },
              { label: 'Total', numeric: true },
              { label: 'Status' },
            ]}
          >
            {orders.data.data.map((o) => (
              <Row key={o.orderNumber}>
                <Cell>
                  <Link to={`/account/orders/${o.orderNumber}`}>{o.orderNumber}</Link>
                </Cell>
                <Cell>
                  {new Date(o.placedAt).toLocaleDateString('en-CA', { dateStyle: 'medium' })}
                </Cell>
                <Cell numeric>{o.itemCount}</Cell>
                <Cell numeric>{formatMoney(o.total)}</Cell>
                <Cell>{STATUS_LABELS[o.status]}</Cell>
              </Row>
            ))}
          </DataTable>
          {orders.data.meta.totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={orders.data.meta.totalPages}
              total={orders.data.meta.total}
              pageSize={orders.data.meta.pageSize}
              hrefFor={(p) => `/account/orders?page=${p}`}
            />
          )}
        </>
      )}
    </>
  );
}
