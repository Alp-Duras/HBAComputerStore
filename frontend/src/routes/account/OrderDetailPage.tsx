import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/apiClient';
import { invoiceUrl, useOrder } from '../../api/checkout';
import { Banner } from '../../components/Banner';
import { Button, buttonClassName } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';
import { formatOrderDate, OrderDetails } from '../../features/orders/OrderDetails';
import { usePageTitle } from '../../lib/use-page-title';
import { STATUS_LABELS } from './OrdersPage';
import styles from './AccountPage.module.css';

/** `/account/orders/:orderNumber`: mirrors the confirmation, amounts as charged (DESIGN.md §12). */
export function OrderDetailPage() {
  const { orderNumber = '' } = useParams();
  usePageTitle(`Order ${orderNumber}`);
  const order = useOrder(orderNumber);
  return (
    <>
      <Link to="/account/orders">All orders</Link>
      <h1 className={styles.title}>Order {orderNumber}</h1>
      {order.isPending && <Skeleton shape="block" count={4} />}
      {order.isError && (
        <Banner
          tone="danger"
          role="alert"
          title={
            order.error instanceof ApiError && order.error.status === 404
              ? 'We could not find that order.'
              : "We couldn't load this order."
          }
          requestId={order.error instanceof ApiError ? order.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void order.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {order.data && (
        <>
          <p className={styles.muted}>
            Placed {formatOrderDate(order.data.placedAt)}. Status:{' '}
            {STATUS_LABELS[order.data.status]}.
          </p>
          <p>
            {/* A native download: the API answers with the PDF as an attachment. */}
            <a
              href={invoiceUrl(order.data.orderNumber)}
              download
              className={buttonClassName('secondary', 'sm')}
            >
              Download invoice (PDF)
            </a>
          </p>
          <OrderDetails order={order.data} />
        </>
      )}
    </>
  );
}
