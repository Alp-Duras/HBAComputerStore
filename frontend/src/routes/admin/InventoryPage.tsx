import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { CATEGORY_LABELS, CATEGORY_SLUGS, type InventoryRowDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useAdminInventory } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Cell, DataTable, Row } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { Pagination } from '../../components/Pagination';
import { Price } from '../../components/Price';
import { Select } from '../../components/Select';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { AdjustStockDialog } from '../../features/admin/AdjustStockDialog';
import { pageHref, useAdminFilters } from '../../features/admin/admin-utils';
import { usePageTitle } from '../../lib/use-page-title';
import styles from './Admin.module.css';

function StockTag({ row }: { row: InventoryRowDto }) {
  if (row.stockQuantity === 0) return <span className={`${styles.tag} ${styles.tagOut}`}>Out</span>;
  if (row.availability === 'low_stock')
    return <span className={`${styles.tag} ${styles.tagLow}`}>Low</span>;
  return null;
}

/** `/admin/inventory`: stock table with search, category and low/out filters (R-43). */
export function InventoryPage() {
  usePageTitle('Inventory');
  const { params, search, apply } = useAdminFilters();
  const inventory = useAdminInventory(search);
  const [q, setQ] = useState(params.get('q') ?? '');
  const [category, setCategory] = useState(params.get('category') ?? '');
  const [stock, setStock] = useState(params.get('stock') ?? '');
  const [adjusting, setAdjusting] = useState<InventoryRowDto | null>(null);
  const [message, setMessage] = useState('');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    apply({ q, category, stock });
  };

  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title}>Inventory</h1>
        <Link to="/admin/products/new">New product</Link>
      </div>
      <form className={styles.toolbar} onSubmit={onSubmit} aria-label="Filter inventory">
        <TextField
          className={styles.toolbarField}
          label="Search"
          helper="Name, SKU or product id"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          className={styles.toolbarField}
          label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={[
            { value: '', label: 'All categories' },
            ...CATEGORY_SLUGS.map((s) => ({ value: s, label: CATEGORY_LABELS[s].plural })),
          ]}
        />
        <Select
          className={styles.toolbarField}
          label="Stock"
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          options={[
            { value: '', label: 'All' },
            { value: 'low', label: 'Low stock' },
            { value: 'out', label: 'Out of stock' },
          ]}
        />
        <Button type="submit" variant="primary">
          Search
        </Button>
      </form>
      <p className={styles.success} role="status">
        {message}
      </p>
      {inventory.isPending && <Skeleton shape="block" count={6} />}
      {inventory.isError && (
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load inventory."
          requestId={inventory.error instanceof ApiError ? inventory.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void inventory.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {inventory.data && (
        <p className={styles.muted}>
          {inventory.data.meta.total.toLocaleString('en-CA')} products, lowest stock first
        </p>
      )}
      {inventory.data && inventory.data.data.length === 0 && (
        <EmptyState title="No products match">Change the search or the filters.</EmptyState>
      )}
      {inventory.data && inventory.data.data.length > 0 && (
        <>
          <DataTable
            caption="Inventory"
            dense
            busy={inventory.isFetching}
            columns={[
              { label: 'Product' },
              { label: 'SKU' },
              { label: 'Category' },
              { label: 'Price', numeric: true },
              { label: 'Stock', numeric: true },
              { label: 'Actions' },
            ]}
          >
            {inventory.data.data.map((row) => (
              <Row key={row.productId}>
                <Cell>
                  <Link to={`/admin/products/${row.productId}`}>{row.name}</Link>
                  {!row.isActive && (
                    <span className={`${styles.tag} ${styles.tagMuted}`}> Hidden</span>
                  )}
                  {row.origin === 'store' && <span className={styles.small}> (store product)</span>}
                </Cell>
                <Cell className={styles.mono}>{row.sku}</Cell>
                <Cell>{row.category.name}</Cell>
                <Cell numeric>
                  <Price size="sm" price={row.price} />
                </Cell>
                <Cell numeric>
                  {row.stockQuantity} <StockTag row={row} />
                </Cell>
                <Cell>
                  <span className={styles.actions}>
                    <Button
                      size="sm"
                      onClick={() => setAdjusting(row)}
                      aria-label={`Adjust stock for ${row.sku}`}
                    >
                      Adjust
                    </Button>
                    <Link
                      to={`/admin/inventory/${row.productId}`}
                      aria-label={`Stock history for ${row.sku}`}
                    >
                      History
                    </Link>
                  </span>
                </Cell>
              </Row>
            ))}
          </DataTable>
          {inventory.data.meta.totalPages > 1 && (
            <Pagination
              page={inventory.data.meta.page}
              totalPages={inventory.data.meta.totalPages}
              total={inventory.data.meta.total}
              pageSize={inventory.data.meta.pageSize}
              hrefFor={(p) => pageHref('/admin/inventory', params, p)}
            />
          )}
        </>
      )}
      <AdjustStockDialog
        row={adjusting}
        onClose={() => setAdjusting(null)}
        onDone={(m) => {
          setMessage(m);
          setAdjusting(null);
        }}
      />
    </>
  );
}
