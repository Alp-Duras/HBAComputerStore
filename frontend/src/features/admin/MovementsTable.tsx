import { Link } from 'react-router';
import type { InventoryMovementDto } from '@bha/shared';
import { Cell, DataTable, Row } from '../../components/DataTable';
import styles from '../../routes/admin/Admin.module.css';
import { formatAdminDate } from './admin-utils';

const REASON_LABELS: Record<InventoryMovementDto['reason'], string> = {
  sale: 'Sale',
  admin_adjustment: 'Stock adjustment',
  correction: 'Correction',
  order_cancelled: 'Order cancelled',
};

/** Inventory movement history (R-44), for one product or the global log. */
export function MovementsTable({
  movements,
  showProduct,
  busy,
}: {
  movements: InventoryMovementDto[];
  showProduct: boolean;
  busy: boolean;
}) {
  return (
    <DataTable
      caption="Stock movements"
      dense
      busy={busy}
      columns={[
        { label: 'Date' },
        ...(showProduct ? [{ label: 'Product' }] : []),
        { label: 'Change', numeric: true },
        { label: 'Stock after', numeric: true },
        { label: 'Reason' },
        { label: 'Order or note' },
        { label: 'By' },
      ]}
    >
      {movements.map((m) => (
        <Row key={m.id}>
          <Cell>{formatAdminDate(m.createdAt)}</Cell>
          {showProduct && (
            <Cell>
              <Link to={`/admin/inventory/${m.productId}`}>
                {m.product?.name ?? `Product ${m.productId}`}
              </Link>
              <br />
              <span className={styles.mono}>{m.product?.sku}</span>
            </Cell>
          )}
          <Cell numeric>
            <span className={m.delta > 0 ? styles.positive : styles.negative}>
              {m.delta > 0 ? `+${m.delta}` : m.delta}
            </span>
          </Cell>
          <Cell numeric>{m.quantityAfter}</Cell>
          <Cell>{REASON_LABELS[m.reason]}</Cell>
          <Cell>
            {m.orderNumber ? (
              <Link to={`/admin/orders/${m.orderNumber}`}>{m.orderNumber}</Link>
            ) : (
              m.note
            )}
          </Cell>
          <Cell>{m.actor?.name ?? 'System'}</Cell>
        </Row>
      ))}
    </DataTable>
  );
}
