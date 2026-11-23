import { useState } from 'react';
import type { CategorySlug } from '@bha/shared';
import { CategoryGlyph } from './CategoryGlyph';
import styles from './ProductImage.module.css';

export interface ProductImageProps {
  src: string | null;
  alt: string;
  category: CategorySlug;
  size: 'thumb' | 'row' | 'card' | 'detail';
  eager?: boolean;
}

/**
 * Fixed-size image box. Null URLs and load failures show the category placeholder, never a
 * broken-image icon (ADR-022, TS-CAT-6). The alt text is the display name in both cases.
 */
export function ProductImage({ src, alt, category, size, eager = false }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && failedSrc !== src;
  return (
    <div className={`${styles.box} ${styles[size]}`}>
      {showImage ? (
        <img
          className={styles.image}
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <CategoryGlyph category={category} className={styles.placeholder} title={alt} />
      )}
    </div>
  );
}
