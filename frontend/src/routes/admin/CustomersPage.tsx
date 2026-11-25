import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/apiClient';
import { useAdminCustomers } from '../../api/admin';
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
import styles from './Admin.module.css';

/** `/admin/customers`: customer accounts with search and status filter (R-42). */
export function CustomersPage() {
  usePageTitle('Customers');
  const { params, search, apply } = useAdminFilters();
  const customers = useAdminCustomers(search);
  const [q, setQ] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState(params.get('status') ?? '');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    apply({ q, status });
  };

  return (
    <>
      <h1 className={styles.title}>Customers</h1>
      <form className={styles.toolbar} onSubmit={onSubmit} aria-label="Filter customers">
        <TextField
          className={styles.toolbarField}
          label="Search"
          helper="Name, username or email"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          className={styles.toolbarField}
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: '', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
        <Button type="submit" variant="primary">
          Search
        </Button>
      </form>
      {customers.isPending && <Skeleton shape="block" count={5} />}
      {customers.isError && (
        <Banner
          tone="danger"
          role="alert"
          title="We couldn't load customers."
          requestId={customers.error instanceof ApiError ? customers.error.requestId : null}
          actions={
            <Button size="sm" onClick={() => void customers.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {customers.data && customers.data.data.length === 0 && (
        <EmptyState title="No customers match">Try another name, username or email.</EmptyState>
      )}
      {customers.data && customers.data.data.length > 0 && (
        <>
          <DataTable
            caption="Customers"
            dense
            busy={customers.isFetching}
            columns={[
              { label: 'Customer' },
              { label: 'Username' },
              { label: 'Email' },
              { label: 'Orders', numeric: true },
              { label: 'Status' },
              { label: 'Joined' },
            ]}
          >
            {customers.data.data.map((c) => (
              <Row key={c.id}>
                <Cell>
                  <Link to={`/admin/customers/${c.id}`}>{c.name}</Link>
                </Cell>
                <Cell>{c.username}</Cell>
                <Cell>{c.email}</Cell>
                <Cell numeric>{c.orderCount}</Cell>
                <Cell>
                  {c.status === 'active' ? (
                    'Active'
                  ) : (
                    <span className={`${styles.tag} ${styles.tagOut}`}>Disabled</span>
                  )}
                </Cell>
                <Cell>{formatAdminDate(c.createdAt)}</Cell>
              </Row>
            ))}
          </DataTable>
          {customers.data.meta.totalPages > 1 && (
            <Pagination
              page={customers.data.meta.page}
              totalPages={customers.data.meta.totalPages}
              total={customers.data.meta.total}
              pageSize={customers.data.meta.pageSize}
              hrefFor={(p) => pageHref('/admin/customers', params, p)}
            />
          )}
        </>
      )}
    </>
  );
}
