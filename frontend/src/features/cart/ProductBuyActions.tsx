import { useEffect, useRef, useState } from 'react';
import { MAX_LINE_QUANTITY, type ProductDetail } from '@bha/shared';
import { Price } from '../../components/Price';
import { QuantityStepper } from '../../components/QuantityStepper';
import { AddToCartButton } from './AddToCartButton';
import styles from './ProductBuyActions.module.css';

/**
 * Quantity stepper (max = stock, capped at 99) and Add to cart for the buy box, plus the mobile
 * sticky buy bar shown once the main button scrolls out of view (DESIGN.md §8).
 */
export function ProductBuyActions({ product }: { product: ProductDetail }) {
  const [quantity, setQuantity] = useState(1);
  const [showSticky, setShowSticky] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const max = Math.min(product.stockQuantity, MAX_LINE_QUANTITY);

  useEffect(() => {
    const node = main.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setShowSticky(!entry?.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className={styles.actions} ref={main}>
        <QuantityStepper label="Quantity" value={quantity} max={max} onChange={setQuantity} />
        <AddToCartButton product={product} quantity={quantity} size="lg" />
      </div>
      {showSticky && (
        <div className={styles.sticky} data-buy-bar>
          <Price price={product.price} size="sm" />
          <AddToCartButton product={product} quantity={quantity} />
        </div>
      )}
    </>
  );
}
