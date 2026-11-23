import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { ProductSummary } from '@bha/shared';
import { productPath } from '../lib/url';
import { AvailabilityTag } from './AvailabilityTag';
import { Price } from './Price';
import { ProductImage } from './ProductImage';
import { MiniLedger } from './SpecLedger';
import { StarRating } from './StarRating';
import styles from './ProductRow.module.css';

export interface ProductViewProps {
  product: ProductSummary;
  /** Purchase action (Add to cart) supplied by the cart feature. */
  action?: ReactNode;
  eagerImage?: boolean;
}

/** The default dense listing row (DESIGN.md §7.1). Image and title both open the detail page. */
export function ProductRow({ product, action, eagerImage }: ProductViewProps) {
  const href = productPath(product);
  return (
    <article className={styles.row} aria-labelledby={`p-${product.id}-title`}>
      <Link to={href} className={styles.imageLink} tabIndex={-1} aria-hidden="true">
        <ProductImage
          src={product.imageUrl}
          alt={product.displayName}
          category={product.category.slug}
          size="row"
          eager={eagerImage}
        />
      </Link>
      <div className={styles.body}>
        <h3 className={styles.title} id={`p-${product.id}-title`}>
          <Link to={href} className={styles.titleLink} title={product.displayName}>
            {product.displayName}
          </Link>
        </h3>
        <MiniLedger
          specs={[
            ...product.keySpecs,
            { key: null, label: 'SKU', valueText: product.sku, valueNum: null, unit: null },
          ]}
        />
        {product.reviewSummary && (
          <StarRating value={product.reviewSummary.average} count={product.reviewSummary.count} />
        )}
      </div>
      <div className={styles.aside}>
        <Price price={product.price} />
        <AvailabilityTag
          availability={product.availability}
          stockQuantity={product.stockQuantity}
        />
        {action}
      </div>
    </article>
  );
}

/** The optional grid card (F-03). */
export function ProductCard({ product, action, eagerImage }: ProductViewProps) {
  const href = productPath(product);
  return (
    <article className={styles.card} aria-labelledby={`c-${product.id}-title`}>
      <Link to={href} className={styles.cardImage} tabIndex={-1} aria-hidden="true">
        <ProductImage
          src={product.imageUrl}
          alt={product.displayName}
          category={product.category.slug}
          size="card"
          eager={eagerImage}
        />
      </Link>
      <h3 className={styles.cardTitle} id={`c-${product.id}-title`}>
        <Link to={href} className={styles.titleLink} title={product.displayName}>
          {product.displayName}
        </Link>
      </h3>
      <MiniLedger specs={product.keySpecs.slice(0, 2)} />
      {product.reviewSummary && (
        <StarRating value={product.reviewSummary.average} count={product.reviewSummary.count} />
      )}
      <div className={styles.cardFoot}>
        <Price price={product.price} />
        <AvailabilityTag
          availability={product.availability}
          stockQuantity={product.stockQuantity}
        />
        {action}
      </div>
    </article>
  );
}
