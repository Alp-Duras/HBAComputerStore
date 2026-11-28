import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/apiClient';
import { adminInvoiceUrl, useAdminOrder } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button, buttonClassName } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';
import { formatAdminDate } from '../../features/admin/admin-utils';
import { CancelOrder } from '../../features/admin/CancelOrder';
import { EditOrderAddress } from '../../features/admin/EditOrderAddress';
import { OrderDetails } from '../../features/orders/OrderDetails';
import { usePageTitle } from '../../lib/use-page-title';
import { STATUS_LABELS } from '../account/OrdersPage';
import styles from './Admin.module.css';

/** `/admin/orders/:orderNumber`: who ordered what, at which price and quantity (R-41). */
export function AdminOrderPage() {
  const { orderNumber = '' } = useParams();
  usePageTitle(`Order ${orderNumber}`);
  const order = useAdminOrder(orderNumber);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<'shipping' | 'billing' | null>(null);
  return (
    <>
      <Link to="/admin/orders">Sales</Link>
      <h1 className={styles.title}>Order {orderNumber}</h1>
      {order.isPending && <Skeleton shape="block" count={4} />}
      {order.isError && (
        <Banner
          tone="danger"
          role="alert"
          title={
            order.error instanceof ApiError ? order.error.message : "We couldn't load this order."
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
          <section className={styles.panel} aria-label="Customer">
            <dl className={styles.definitions}>
              <dt className={styles.term}>Customer</dt>
              <dd>
                <Link to={`/admin/customers/${order.data.customer.id}`}>
                  {order.data.customer.name}
                </Link>{' '}
                ({order.data.customer.username})
              </dd>
              <dt className={styles.term}>Email</dt>
              <dd>{order.data.customer.email}</dd>
              <dt className={styles.term}>Placed</dt>
              <dd>{formatAdminDate(order.data.placedAt)}</dd>
              <dt className={styles.term}>Status</dt>
              <dd>
                {order.data.status === 'cancelled' ? (
                  <span className={`${styles.tag} ${styles.tagOut}`}>Cancelled</span>
                ) : (
                  STATUS_LABELS[order.data.status]
                )}
              </dd>
              {order.data.cancelReason && (
                <>
                  <dt className={styles.term}>Cancel reason</dt>
                  <dd>{order.data.cancelReason}</dd>
                </>
              )}
            </dl>
            <div className={styles.actions}>
              {/* A native download: the API answers with the PDF as an attachment. */}
              <a
                href={adminInvoiceUrl(order.data.orderNumber)}
                download
                className={buttonClassName('secondary', 'sm')}
              >
                Download invoice (PDF)
              </a>
            </div>
            {order.data.status === 'paid' && (
              <CancelOrder
                order={order.data}
                onCancelled={() => {
                  setEditing(null);
                  setNotice(
                    `Order ${orderNumber} was cancelled. Stock went back to inventory and the simulated refund was recorded.`,
                  );
                }}
              />
            )}
          </section>
          {notice && <Banner tone="success" role="status" title={notice} />}
          {order.data.status === 'paid' && (
            <section className={styles.panel} aria-labelledby="order-addresses">
              <h2 id="order-addresses" className={styles.panelTitle}>
                Order addresses
              </h2>
              {editing ? (
                <EditOrderAddress
                  key={editing}
                  order={order.data}
                  kind={editing}
                  onDone={(message) => {
                    setEditing(null);
                    setNotice(message);
                  }}
                />
              ) : (
                <>
                  <p className={styles.muted}>
                    Changes apply to this order only; the customer's saved addresses and the amounts
                    charged stay the same.
                  </p>
                  <div className={styles.actions}>
                    <Button
                      size="sm"
                      onClick={() => {
                        setNotice(null);
                        setEditing('shipping');
                      }}
                    >
                      Edit shipping address
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setNotice(null);
                        setEditing('billing');
                      }}
                    >
                      Edit billing address
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}
          <OrderDetails order={order.data} />
        </>
      )}
    </>
  );
}
