import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  CATEGORY_LABELS,
  CATEGORY_SLUGS,
  CATEGORY_SPEC_NAMES,
  createProductSchema,
  parseDollarsToCents,
  type CategorySlug,
} from '@bha/shared';
import { ApiError } from '../../api/apiClient';
import { useCreateProduct } from '../../api/admin';
import { useBrands } from '../../api/catalog';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { ErrorSummary, type ErrorSummaryItem } from '../../components/ErrorSummary';
import { Select } from '../../components/Select';
import { TextField } from '../../components/TextField';
import { usePageTitle } from '../../lib/use-page-title';
import styles from './Admin.module.css';

const NEW_BRAND = 'new';

/**
 * `/admin/products/new` (R-45, DESIGN.md §13): Basics, Pricing and stock, Specifications. The
 * price is a store CAD price; spec fields come from the category's verified spec names.
 */
export function NewProductPage() {
  usePageTitle('New product');
  const navigate = useNavigate();
  const create = useCreateProduct();
  const summaryRef = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState<CategorySlug>('cpu');
  const brands = useBrands(category);
  const [brand, setBrand] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [specs, setSpecs] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<ApiError | null>(null);

  const fieldIds: Record<string, string> = {
    category: 'np-category',
    brandId: 'np-brand',
    newBrandName: 'np-new-brand',
    name: 'np-name',
    priceCadCents: 'np-price',
    initialQuantity: 'np-quantity',
    description: 'np-description',
    imageUrl: 'np-image',
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const issues: Record<string, string> = {};
    const priceCents = price.trim() === '' ? null : parseDollarsToCents(price);
    if (price.trim() !== '' && priceCents === null)
      issues.priceCadCents = 'Enter a price like 249.99.';
    const body = {
      category,
      ...(brand === NEW_BRAND
        ? { newBrandName: newBrand }
        : brand
          ? { brandId: Number(brand) }
          : {}),
      name,
      priceCadCents: priceCents,
      initialQuantity: /^\d+$/.test(quantity.trim()) ? Number(quantity.trim()) : Number.NaN,
      description: description.trim() === '' ? null : description,
      imageUrl: imageUrl.trim() === '' ? null : imageUrl.trim(),
      specs: Object.entries(specs)
        .filter(([, v]) => v.trim() !== '')
        .map(([n, v]) => ({ name: n, value: v })),
    };
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      for (const i of parsed.error.issues) issues[String(i.path[0])] ??= i.message;
    }
    setErrors(issues);
    if (!parsed.success || Object.keys(issues).length > 0) {
      window.requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    try {
      const product = await create.mutateAsync(parsed.data);
      navigate(`/admin/products/${product.id}?created=1`);
    } catch (error) {
      if (error instanceof ApiError) {
        const detail = (error.details as { path?: string; message?: string }[])[0];
        if (detail?.path && detail.message)
          setErrors({ [detail.path.split('.')[0]!]: detail.message });
        else setServerError(error);
      }
    }
  };

  const summary: ErrorSummaryItem[] = Object.entries(errors).map(([k, message]) => ({
    fieldId: fieldIds[k] ?? null,
    message,
  }));

  return (
    <>
      <h1 className={styles.title}>New product</h1>
      <form className={styles.form} onSubmit={(e) => void onSubmit(e)} noValidate>
        <ErrorSummary ref={summaryRef} items={summary} />
        {serverError && (
          <Banner
            tone="danger"
            role="alert"
            title={serverError.message}
            requestId={serverError.requestId}
          />
        )}

        <section className={styles.panel} aria-labelledby="np-basics">
          <h2 id="np-basics" className={styles.panelTitle}>
            Basics
          </h2>
          <Select
            id="np-category"
            label="Category"
            value={category}
            error={errors.category}
            onChange={(e) => {
              setCategory(e.target.value as CategorySlug);
              setSpecs({});
              setBrand('');
            }}
            options={CATEGORY_SLUGS.map((s) => ({ value: s, label: CATEGORY_LABELS[s].singular }))}
          />
          <Select
            id="np-brand"
            label="Brand"
            value={brand}
            error={errors.brandId}
            onChange={(e) => setBrand(e.target.value)}
            options={[
              { value: '', label: brands.isPending ? 'Loading brands…' : 'Choose a brand' },
              { value: NEW_BRAND, label: 'A new brand…' },
              ...(brands.data ?? []).map((b) => ({ value: String(b.id), label: b.name })),
            ]}
          />
          {brand === NEW_BRAND && (
            <TextField
              id="np-new-brand"
              label="New brand name"
              value={newBrand}
              error={errors.newBrandName}
              onChange={(e) => setNewBrand(e.target.value)}
            />
          )}
          <TextField
            id="np-name"
            label="Product name"
            helper="Start with the brand, like the catalog: Corsair Vengeance 32 GB"
            value={name}
            error={errors.name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className={styles.field}>
            <label htmlFor="np-description" className={styles.fieldLabel}>
              Description (optional)
            </label>
            <textarea
              id="np-description"
              className={styles.textarea}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            {errors.description && <span className={styles.negative}>{errors.description}</span>}
          </div>
          <TextField
            id="np-image"
            label="Image address"
            labelNote="(optional)"
            helper="An https image from an allowed image host; otherwise the category placeholder is shown"
            value={imageUrl}
            error={errors.imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
          />
        </section>

        <section className={styles.panel} aria-labelledby="np-pricing">
          <h2 id="np-pricing" className={styles.panelTitle}>
            Pricing and stock
          </h2>
          <TextField
            id="np-price"
            label="Store price (CAD)"
            labelNote="(optional)"
            helper="Like 249.99. Without a price the product is shown but cannot be bought."
            inputMode="decimal"
            value={price}
            error={errors.priceCadCents}
            onChange={(e) => setPrice(e.target.value)}
          />
          <TextField
            id="np-quantity"
            label="Initial quantity"
            inputMode="numeric"
            value={quantity}
            error={errors.initialQuantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </section>

        <section className={styles.panel} aria-labelledby="np-specs">
          <h2 id="np-specs" className={styles.panelTitle}>
            Specifications
          </h2>
          <p className={styles.small}>
            Leave a spec empty when it does not apply. Values are shown exactly as entered.
          </p>
          {errors.specs && <p className={styles.negative}>{errors.specs}</p>}
          <div className={styles.grid2}>
            {CATEGORY_SPEC_NAMES[category].map((specName) => (
              <TextField
                key={`${category}-${specName}`}
                label={specName}
                labelNote="(optional)"
                maxLength={100}
                value={specs[specName] ?? ''}
                onChange={(e) => setSpecs((s) => ({ ...s, [specName]: e.target.value }))}
              />
            ))}
          </div>
        </section>

        <div className={styles.actions}>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={create.isPending}
            loadingLabel="Saving…"
          >
            Save product
          </Button>
        </div>
      </form>
    </>
  );
}
