import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { MAX_LINE_QUANTITY, formatMoney, type CartLineDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useRemoveCartLine, useSetCartQuantity } from '../../api/cart';
import { AvailabilityTag } from '../../components/AvailabilityTag';
import { Button } from '../../components/Button';
import { Price } from '../../components/Price';
import { ProductImage } from '../../components/ProductImage';
import { QuantityStepper } from '../../components/QuantityStepper';
import { productPath } from '../../lib/url';
import styles from './CartLine.module.css';

export interface CartLineProps {
  line: CartLineDto;
  onPendingChange: (productId: number, pending: boolean) => void;
}

function issueText(line: CartLineDto): string | null {
  if (!line.issue) return null;
  if (line.issue.code === 'INSUFFICIENT_STOCK') {
    return `Only ${line.issue.available} available. Reduce the quantity to continue.`;
  }
  return 'This part is no longer available to buy. Remove it to continue.';
}

/**
 * One cart line. Quantity changes are optimistic: the stepper updates at once, the request is
 * debounced 250 ms, the server's cart replaces the cache, and on error the quantity reverts with
 * an inline message (DESIGN.md §10). Amounts always come from the server.
 */
export function CartLine({ line, onPendingChange }: CartLineProps) {
  const { product } = line;
  const setQuantity = useSetCartQuantity();
  const remove = useRemoveCartLine();
  const [quantity, setLocal] = useState(line.quantity);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const messageId = useId();

  useEffect(() => setLocal(line.quantity), [line.quantity]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const change = (next: number) => {
    setLocal(next);
    setError(null);
    onPendingChange(product.id, true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setQuantity.mutate(
        { productId: product.id, quantity: next },
        {
          onError: (e) => {
            setLocal(line.quantity);
            setError(
              e instanceof ApiError ? e.message : 'We could not update the quantity. Try again.',
            );
          },
          onSettled: () => onPendingChange(product.id, false),
        },
      );
    }, 250);
  };

  const issue = issueText(line);
  const message = error ?? issue;
  const max = Math.max(quantity, Math.min(product.stockQuantity, MAX_LINE_QUANTITY));

  return (
    <li className={styles.line}>
      <Link to={productPath(product)} tabIndex={-1} aria-hidden="true" className={styles.image}>
        <ProductImage
          src={product.imageUrl}
          alt={product.displayName}
          category={product.category.slug}
          size="row"
        />
      </Link>
      <div className={styles.body}>
        <h2 className={styles.title}>
          <Link to={productPath(product)} className={styles.titleLink}>
            {product.displayName}
          </Link>
        </h2>
        <p className={styles.meta}>
          SKU <span className={styles.sku}>{product.sku}</span>
          <AvailabilityTag
            availability={product.availability}
            stockQuantity={product.stockQuantity}
          />
        </p>
        <Price price={line.unitPrice} size="sm" />
        {message && (
          <p
            id={messageId}
            className={
              error || line.issue?.code === 'PRODUCT_NOT_PURCHASABLE'
                ? styles.danger
                : styles.warning
            }
            role={error ? 'alert' : undefined}
          >
            {message}
          </p>
        )}
      </div>
      <div className={styles.controls}>
        <QuantityStepper
          label={`Quantity of ${product.displayName}`}
          hideLabel
          value={quantity}
          max={max}
          onChange={change}
          disabled={line.issue?.code === 'PRODUCT_NOT_PURCHASABLE'}
          describedBy={message ? messageId : undefined}
        />
        <p className={styles.lineTotal}>
          <span className="visually-hidden">Line total </span>
          {line.lineTotal ? formatMoney(line.lineTotal) : '—'}
        </p>
        <Button
          variant="tertiary"
          size="sm"
          loading={remove.isPending}
          loadingLabel="Removing…"
          onClick={() =>
            remove.mutate(
              { productId: product.id },
              {
                // The line disappears, so focus moves to the cart heading instead of the page body.
                onSuccess: () => document.querySelector<HTMLElement>('main h1')?.focus(),
                onError: (e) =>
                  setError(
                    e instanceof ApiError ? e.message : 'We could not remove this part. Try again.',
                  ),
              },
            )
          }
          aria-label={`Remove ${product.displayName}`}
        >
          Remove
        </Button>
      </div>
    </li>
  );
}
