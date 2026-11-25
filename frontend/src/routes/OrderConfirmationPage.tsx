import { Link, useParams } from 'react-router';
import { ApiError } from '../api/apiClient';
import { useOrder } from '../api/checkout';
import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { RequireAuth } from '../features/account/RequireAuth';
import { formatOrderDate, OrderDetails } from '../features/orders/OrderDetails';
import { usePageTitle } from '../lib/use-page-title';
import styles from '../features/checkout/Checkout.module.css';

function Confirmation({ orderNumber }: { orderNumber: string }) {
  const order = useOrder(orderNumber);
  if (order.isPending) return <Skeleton shape="block" count={4} />;
  if (order.isError) {
    return (
      <Banner
        tone="danger"
        role="alert"
        title="We couldn't load this order."
        requestId={order.error instanceof ApiError ? order.error.requestId : null}
        actions={
          <Button size="sm" onClick={() => void order.refetch()}>
            Retry
          </Button>
        }
      >
        Your order history has every order you placed.
      </Banner>
    );
  }
  return (
    <>
      <p className={styles.muted}>Placed {formatOrderDate(order.data.placedAt)}</p>
      <Banner tone="success" title="This was a demonstration payment. No money was charged." />
      <OrderDetails order={order.data} />
      <div className={styles.links}>
        <Link to={`/account/orders/${orderNumber}`}>View order</Link>
        <Link to="/c/all">Continue shopping</Link>
      </div>
    </>
  );
}

/** `/orders/:orderNumber/confirmation` (R-34, DESIGN.md §11 "Confirmation"). */
export function OrderConfirmationPage() {
  const { orderNumber = '' } = useParams();
  usePageTitle(`Order ${orderNumber} placed`);
  return (
    <RequireAuth>
      <div className={styles.page}>
        <h1 className={styles.title}>Order {orderNumber} placed</h1>
        <Confirmation orderNumber={orderNumber} />
      </div>
    </RequireAuth>
  );
}
