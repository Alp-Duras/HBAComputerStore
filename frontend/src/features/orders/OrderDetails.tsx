import { Link } from 'react-router';
import { formatMoney, PROVINCE_NAMES, type OrderAddressDto, type OrderDto } from '@bha/shared';
import { Banner } from '../../components/Banner';
import { Cell, DataTable, Row } from '../../components/DataTable';
import { Price } from '../../components/Price';
import { TotalsSummary } from '../../components/TotalsSummary';
import { BRAND_LABELS } from '../checkout/card-validation';
import styles from './OrderDetails.module.css';

export function formatOrderDate(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'long', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

function Address({ title, address }: { title: string; address: OrderAddressDto }) {
  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>{title}</h3>
      <address className={styles.address}>
        {address.fullName}
        <br />
        {address.line1}
        {address.line2 && (
          <>
            <br />
            {address.line2}
          </>
        )}
        <br />
        {address.city}, {PROVINCE_NAMES[address.province]} {address.postalCode}
      </address>
    </div>
  );
}

/**
 * An order as charged (FR-CO-7, DESIGN.md §11 confirmation, §12 order detail): lines with their
 * CAD unit price and basis label, the stored itemized totals, addresses and card. Nothing here is
 * recomputed.
 */
export function OrderDetails({ order }: { order: OrderDto }) {
  const card = order.payment.brand
    ? `${BRAND_LABELS[order.payment.brand]} ending ${order.payment.last4}`
    : 'Card';
  return (
    <div className={styles.details}>
      {order.cancellation && (
        <Banner
          tone="warning"
          title={`Cancelled on ${formatOrderDate(order.cancellation.cancelledAt)}`}
        >
          A simulated refund of {formatMoney(order.cancellation.refund)} was recorded. No money
          moves in this demonstration store. The amounts below are as originally charged.
        </Banner>
      )}
      <DataTable
        caption={`Items in order ${order.orderNumber}`}
        columns={[
          { label: 'Item' },
          { label: 'Unit price', numeric: true },
          { label: 'Qty', numeric: true },
          { label: 'Line total', numeric: true },
        ]}
      >
        {order.lines.map((line) => (
          <Row key={line.productId}>
            <Cell>
              <Link to={`/p/${line.productId}`} className={styles.name}>
                {line.name}
              </Link>
              <span className={styles.sku}>SKU {line.sku}</span>
            </Cell>
            <Cell numeric>
              <Price
                size="sm"
                price={{
                  amount: line.unitPrice,
                  basis: line.priceBasis,
                  source: line.sourceUnitPrice,
                }}
              />
            </Cell>
            <Cell numeric>{line.quantity}</Cell>
            <Cell numeric>{formatMoney(line.lineTotal)}</Cell>
          </Row>
        ))}
      </DataTable>
      <div className={styles.grid}>
        <section className={styles.block} aria-label="Totals as charged">
          <h3 className={styles.blockTitle}>Totals (CAD, as charged)</h3>
          <TotalsSummary totals={order.totals} />
        </section>
        <Address title="Shipping address" address={order.shippingAddress} />
        <Address title="Billing address" address={order.billingAddress} />
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Shipping and payment</h3>
          <p>
            {order.totals.shippingMethod === 'express' ? 'Express' : 'Regular'} shipping
            <br />
            {card}
          </p>
        </div>
      </div>
    </div>
  );
}
