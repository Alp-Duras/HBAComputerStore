import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { formatMoney, parseDollarsToCents, type AdminProductDto } from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useAdminProduct, useUpdateProduct } from '../../api/admin';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { Price } from '../../components/Price';
import { Skeleton } from '../../components/Skeleton';
import { TextField } from '../../components/TextField';
import { AdminReviews } from '../../features/admin/AdminReviews';
import { usePageTitle } from '../../lib/use-page-title';
import styles from './Admin.module.css';

function centsToDollars(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

function EditForm({ product }: { product: AdminProductDto }) {
  const update = useUpdateProduct(product.id);
  const [price, setPrice] = useState(
    product.storePrice ? centsToDollars(product.storePrice.cents) : '',
  );
  const [description, setDescription] = useState(product.description ?? '');
  const [active, setActive] = useState(product.isActive);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setPrice(product.storePrice ? centsToDollars(product.storePrice.cents) : '');
    setDescription(product.description ?? '');
    setActive(product.isActive);
  }, [product]);

  const save = async (storePriceCadCents: number | null, success: string) => {
    setError(null);
    try {
      await update.mutateAsync({
        storePriceCadCents,
        description: description.trim() === '' ? null : description,
        isActive: active,
      });
      setMessage(success);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The product could not be saved.');
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cents = price.trim() === '' ? null : parseDollarsToCents(price);
    if (price.trim() !== '' && cents === null) {
      setError('Enter a price like 249.99.');
      return;
    }
    const changedPrice = cents !== (product.storePrice?.cents ?? null);
    void save(cents, changedPrice ? 'Store price updated' : 'Product saved');
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <p className={styles.success} role="status">
        {message}
      </p>
      {error && <Banner tone="danger" role="alert" title={error} />}
      <section className={styles.panel} aria-labelledby="pricing">
        <h2 id="pricing" className={styles.panelTitle}>
          Pricing
        </h2>
        <dl className={styles.definitions}>
          <dt className={styles.term}>Customer price now</dt>
          <dd>
            <Price price={product.price} />
          </dd>
          {product.origin === 'catalog' && (
            <>
              <dt className={styles.term}>Catalog source price</dt>
              <dd>
                {product.sourcePrice ? formatMoney(product.sourcePrice) : 'None in the catalog'}
              </dd>
              <dt className={styles.term}>Fixed converted price</dt>
              <dd>
                {product.catalogPrice
                  ? `${formatMoney(product.catalogPrice)} (converted once at 1 EUR = 1.5785 CAD, 2026-10-21)`
                  : 'None'}
              </dd>
            </>
          )}
        </dl>
        <TextField
          label="Store CAD price"
          labelNote="(optional)"
          helper={
            product.origin === 'catalog'
              ? 'Overrides the fixed converted price. Leave empty to use the converted price.'
              : 'Leave empty to show the product without a price.'
          }
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        {product.storePrice && product.origin === 'catalog' && (
          <div>
            <Button
              variant="tertiary"
              onClick={() => {
                setPrice('');
                void save(null, 'Store price cleared');
              }}
            >
              Clear store price
            </Button>
          </div>
        )}
      </section>
      <section className={styles.panel} aria-labelledby="details">
        <h2 id="details" className={styles.panelTitle}>
          Description and visibility
        </h2>
        <div className={styles.field}>
          <label htmlFor="pe-description" className={styles.fieldLabel}>
            Description
          </label>
          <textarea
            id="pe-description"
            className={styles.textarea}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <Checkbox
          label="Show this product in the store"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
      </section>
      <div className={styles.actions}>
        <Button type="submit" variant="primary" loading={update.isPending} loadingLabel="Saving…">
          Save product
        </Button>
      </div>
    </form>
  );
}

/** `/admin/products/:productId`: store CAD price, description and visibility (R-45, DESIGN.md §13). */
export function ProductEditPage() {
  const { productId: raw = '' } = useParams();
  const productId = Number(raw);
  const [params] = useSearchParams();
  const product = useAdminProduct(productId);
  usePageTitle(product.data ? `Edit ${product.data.sku}` : 'Edit product');

  if (product.isPending) return <Skeleton shape="block" count={4} />;
  if (product.isError) {
    return (
      <Banner
        tone="danger"
        role="alert"
        title={
          product.error instanceof ApiError
            ? product.error.message
            : "We couldn't load this product."
        }
        requestId={product.error instanceof ApiError ? product.error.requestId : null}
        actions={<Link to="/admin/inventory">Inventory</Link>}
      />
    );
  }
  const p = product.data;
  return (
    <>
      <Link to="/admin/inventory">Inventory</Link>
      <h1 className={styles.title}>{p.name}</h1>
      {params.get('created') === '1' && (
        <Banner tone="success" title="Product created">
          It is now in the catalog listings and search.
        </Banner>
      )}
      <section className={styles.panel} aria-label="Product facts">
        <dl className={styles.definitions}>
          <dt className={styles.term}>SKU</dt>
          <dd className={styles.mono}>{p.sku}</dd>
          <dt className={styles.term}>Category</dt>
          <dd>{p.category.name}</dd>
          <dt className={styles.term}>Brand</dt>
          <dd>{p.brand.name}</dd>
          <dt className={styles.term}>Origin</dt>
          <dd>{p.origin === 'catalog' ? 'Catalog (read-only data)' : 'Store product'}</dd>
          <dt className={styles.term}>Stock</dt>
          <dd>
            {p.stockQuantity} <Link to={`/admin/inventory/${p.id}`}>Stock history</Link>
          </dd>
          <dt className={styles.term}>Storefront</dt>
          <dd>
            <Link to={`/p/${p.id}`}>View product page</Link>
          </dd>
        </dl>
      </section>
      <EditForm product={p} />
      <AdminReviews productId={p.id} />
    </>
  );
}
