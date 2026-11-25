import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { formatMoney, ORDER_STATUSES } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useAdminOrders } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Cell, DataTable, Row } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { Pagination } from '../../components/Pagination';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { formatAdminDate, pageHref, useAdminFilters } from '../../features/admin/admin-utils';
import { usePageTitle } from '../../lib/use-page-title';
import { STATUS_LABELS } from '../account/OrdersPage';
import styles from './Admin.module.css';

type SortKey = 'placed' | 'total';

/** `/admin/orders`: sales history filterable by customer, product, date and status (R-40). */
export function SalesPage() {
  usePageTitle('Sales');
  const { params, search, apply } = useAdminFilters();
  const orders = useAdminOrders(search);
  const [draft, setDraft] = useState({
    customer: params.get('customer') ?? '',
    product: params.get('product') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    status: params.get('status') ?? '',
  });
  const sort = params.get('sort') ?? 'placed_desc';
  const sortState = (k: SortKey) =>
    sort === `${k}_asc` ? 'ascending' : sort === `${k}_desc` ? 'descending' : 'none';
  const toggle = (k: SortKey) => () =>
    apply({ sort: sort === `${k}_desc` ? `${k}_asc` : `${k}_desc` });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    apply(draft);
  };
  const set = (k: keyof typeof draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  return (
    <>
      <h1 className={styles.title}>Sales</h1>
      <form className={styles.toolbar} onSubmit={onSubmit} aria-label="Filter sales">
        <TextField
          className={styles.toolbarField}
          label="Customer"
          helper="Name, username or email"
          value={draft.customer}
          onChange={set('customer')}
        />
        <TextField
          className={styles.toolbarField}
          label="Product"
          helper="Name, SKU or id"
          value={draft.product}
          onChange={set('product')}
        />
        <TextField
          className={styles.toolbarField}
          label="From"
          type="date"
          value={draft.from}
          onChange={set('from')}
        />
        <TextField
          className={styles.toolbarField}
          label="To"
          type="date"
          value={draft.to}
          onChange={set('to')}
        />
        <Select
          className={styles.toolbarField}
          label="Status"
          value={draft.status}
          onChange={set('status')}
          options={[
            { value: '', label: 'Any status' },
            ...ORDER_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
          ]}
        />
        <div className={styles.actions}>
          <Button type="submit" variant="primary">
            Apply filters
          </Button>
          <Button
            variant="tertiary"
            onClick={() => {
              const empty = { customer: '', product: '', from: '', to: '', status: '' };
              setDraft(empty);
              apply(empty);
            }}
          >
            Clear
          </Button>
        </div>
      </form>

      {orders.isPending && <Skeleton shape="block" count={5} />}
      {orders.isError && (
        <Banner
          tone="danger"
          role="alert"
          title={
            orders.error instanceof ApiError ? orders.error.message : "We couldn't load sales."
          }
          requestId={orders.error instanceof ApiError ? orders.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void orders.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {orders.data && (
        <p className={styles.muted} role="status">
          {orders.data.meta.total.toLocaleString('en-CA')}{' '}
          {orders.data.meta.total === 1 ? 'order' : 'orders'}
        </p>
      )}
      {orders.data && orders.data.data.length === 0 && (
        <EmptyState title="No orders match these filters">Change or clear the filters.</EmptyState>
      )}
      {orders.data && orders.data.data.length > 0 && (
        <>
          <DataTable
            caption="Sales history"
            dense
            busy={orders.isFetching}
            columns={[
              { label: 'Order' },
              {
                label: 'Date',
                sort: { direction: sortState('placed'), onToggle: toggle('placed') },
              },
              { label: 'Customer' },
              { label: 'Items', numeric: true },
              {
                label: 'Total',
                numeric: true,
                sort: { direction: sortState('total'), onToggle: toggle('total') },
              },
              { label: 'Status' },
            ]}
          >
            {orders.data.data.map((o) => (
              <Row key={o.orderNumber}>
                <Cell>
                  <Link to={`/admin/orders/${o.orderNumber}`}>{o.orderNumber}</Link>
                </Cell>
                <Cell>{formatAdminDate(o.placedAt)}</Cell>
                <Cell>
                  <Link to={`/admin/customers/${o.customer.id}`}>{o.customer.name}</Link>
                  <br />
                  <span className={styles.small}>{o.customer.email}</span>
                </Cell>
                <Cell numeric>{o.itemCount}</Cell>
                <Cell numeric>{formatMoney(o.total)}</Cell>
                <Cell>{STATUS_LABELS[o.status]}</Cell>
              </Row>
            ))}
          </DataTable>
          {orders.data.meta.totalPages > 1 && (
            <Pagination
              page={orders.data.meta.page}
              totalPages={orders.data.meta.totalPages}
              total={orders.data.meta.total}
              pageSize={orders.data.meta.pageSize}
              hrefFor={(p) => pageHref('/admin/orders', params, p)}
            />
          )}
        </>
      )}
    </>
  );
}
