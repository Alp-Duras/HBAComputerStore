import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/apiClient';
import { useAdminMovements, useAdminProduct, useProductMovements } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { Pagination } from '../../components/Pagination';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { pageHref, useAdminFilters } from '../../features/admin/admin-utils';
import { MovementsTable } from '../../features/admin/MovementsTable';
import { usePageTitle } from '../../lib/use-page-title';
import styles from './Admin.module.css';

function ErrorBanner({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <Banner
      tone="danger"
      role="alert"
      title={error instanceof ApiError ? error.message : "We couldn't load the stock history."}
      requestId={error instanceof ApiError ? error.requestId : null}
      actions={
        <Button size="sm" onClick={retry}>
          Retry
        </Button>
      }
    />
  );
}

/** `/admin/inventory/:productId`: one product's stock history (R-44). */
export function ProductMovementsPage() {
  const { productId: raw = '' } = useParams();
  const productId = Number(raw);
  const { params, search } = useAdminFilters();
  const product = useAdminProduct(productId);
  const movements = useProductMovements(productId, search);
  usePageTitle(product.data ? `Stock history: ${product.data.sku}` : 'Stock history');
  return (
    <>
      <Link to="/admin/inventory">Inventory</Link>
      <h1 className={styles.title}>Stock history{product.data ? `: ${product.data.name}` : ''}</h1>
      {product.data && (
        <p className={styles.muted}>
          SKU <span className={styles.mono}>{product.data.sku}</span>, current stock{' '}
          {product.data.stockQuantity}.{' '}
          <Link to={`/admin/products/${productId}`}>Edit product</Link>
        </p>
      )}
      {movements.isPending && <Skeleton shape="block" count={4} />}
      {movements.isError && (
        <ErrorBanner error={movements.error} retry={() => void movements.refetch()} />
      )}
      {movements.data && movements.data.data.length === 0 && (
        <EmptyState title="No stock changes yet">
          The stock is still the initial quantity. Sales and adjustments appear here.
        </EmptyState>
      )}
      {movements.data && movements.data.data.length > 0 && (
        <>
          <MovementsTable
            movements={movements.data.data}
            showProduct={false}
            busy={movements.isFetching}
          />
          {movements.data.meta.totalPages > 1 && (
            <Pagination
              page={movements.data.meta.page}
              totalPages={movements.data.meta.totalPages}
              total={movements.data.meta.total}
              pageSize={movements.data.meta.pageSize}
              hrefFor={(p) => pageHref(`/admin/inventory/${productId}`, params, p)}
            />
          )}
        </>
      )}
    </>
  );
}

/** `/admin/movements`: the global stock movement log with date and reason filters (R-44). */
export function MovementsPage() {
  usePageTitle('Stock movements');
  const { params, search, apply } = useAdminFilters();
  const movements = useAdminMovements(search);
  const [from, setFrom] = useState(params.get('from') ?? '');
  const [to, setTo] = useState(params.get('to') ?? '');
  const [reason, setReason] = useState(params.get('reason') ?? '');
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    apply({ from, to, reason });
  };
  return (
    <>
      <h1 className={styles.title}>Stock movements</h1>
      <form className={styles.toolbar} onSubmit={onSubmit} aria-label="Filter stock movements">
        <TextField
          className={styles.toolbarField}
          label="From"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <TextField
          className={styles.toolbarField}
          label="To"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        <Select
          className={styles.toolbarField}
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          options={[
            { value: '', label: 'Any reason' },
            { value: 'sale', label: 'Sale' },
            { value: 'admin_adjustment', label: 'Stock adjustment' },
            { value: 'correction', label: 'Correction' },
          ]}
        />
        <Button type="submit" variant="primary">
          Apply filters
        </Button>
      </form>
      {movements.isPending && <Skeleton shape="block" count={5} />}
      {movements.isError && (
        <ErrorBanner error={movements.error} retry={() => void movements.refetch()} />
      )}
      {movements.data && movements.data.data.length === 0 && (
        <EmptyState title="No stock movements match">Change or clear the filters.</EmptyState>
      )}
      {movements.data && movements.data.data.length > 0 && (
        <>
          <MovementsTable movements={movements.data.data} showProduct busy={movements.isFetching} />
          {movements.data.meta.totalPages > 1 && (
            <Pagination
              page={movements.data.meta.page}
              totalPages={movements.data.meta.totalPages}
              total={movements.data.meta.total}
              pageSize={movements.data.meta.pageSize}
              hrefFor={(p) => pageHref('/admin/movements', params, p)}
            />
          )}
        </>
      )}
    </>
  );
}
