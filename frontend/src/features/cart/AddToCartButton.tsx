import { Check } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { ProductSummary } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useAddToCart } from '../../api/cart';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import styles from './AddToCartButton.module.css';

export interface AddToCartButtonProps {
  product: Pick<ProductSummary, 'id' | 'displayName' | 'availability'>;
  quantity?: number;
  size?: 'md' | 'lg';
  full?: boolean;
}

/**
 * Add to cart with the DESIGN.md §15 feedback: "Added" with a check for 1.5 s and a toast
 * offering "View cart". Errors are shown inline next to the button, never only as a toast.
 */
export function AddToCartButton({
  product,
  quantity = 1,
  size = 'md',
  full = false,
}: AddToCartButtonProps) {
  const add = useAddToCart();
  const toast = useToast();
  const errorId = useId();
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(false), 1500);
    return () => window.clearTimeout(t);
  }, [added]);

  const purchasable = product.availability === 'in_stock' || product.availability === 'low_stock';
  if (!purchasable) {
    // Unpurchasable products keep their text state (price unavailable, out of stock); no action.
    return null;
  }

  const onClick = () => {
    setError(null);
    add.mutate(
      { productId: product.id, quantity },
      {
        onSuccess: () => {
          setAdded(true);
          toast({
            text: `Added to cart: ${product.displayName}`,
            action: { label: 'View cart', to: '/cart' },
          });
        },
        onError: (e) =>
          setError(e instanceof ApiError ? e.message : 'We could not add this part. Try again.'),
      },
    );
  };

  return (
    <div className={full ? `${styles.wrapper} ${styles.full}` : styles.wrapper}>
      <Button
        variant="primary"
        size={size}
        full={full}
        loading={add.isPending}
        loadingLabel="Adding…"
        onClick={onClick}
        aria-describedby={error ? errorId : undefined}
        aria-label={
          added ? `Added ${product.displayName} to cart` : `Add ${product.displayName} to cart`
        }
        className={added ? styles.added : undefined}
      >
        {added ? (
          <>
            <Check aria-hidden="true" className={styles.icon} /> Added
          </>
        ) : (
          'Add to cart'
        )}
      </Button>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
