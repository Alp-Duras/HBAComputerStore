import { useState } from 'react';
import {
  CATEGORY_LABELS,
  CATEGORY_SLUGS,
  salesReportQuerySchema,
  type CategorySlug,
} from '@bha/shared';
import { salesReportUrl } from '../../api/admin';
import { useBrands } from '../../api/catalog';
import { Banner } from '../../components/Banner';
import { buttonClassName } from '../../components/Button';
import { Radio } from '../../components/Radio';
import { Select } from '../../components/Select';
import { usePageTitle } from '../../lib/use-page-title';
import styles from './Admin.module.css';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** `/admin/reports`: the sales report PDF by month or year, category and brand (F-35, T-8.7). */
export function ReportsPage() {
  usePageTitle('Reports');
  const now = new Date();
  const thisYear = now.getUTCFullYear();
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [year, setYear] = useState(String(thisYear));
  const [month, setMonth] = useState(String(now.getUTCMonth() + 1));
  const [category, setCategory] = useState<CategorySlug | ''>('');
  const [brand, setBrand] = useState('');
  const brands = useBrands(category || undefined);

  const params = new URLSearchParams({ period, year });
  if (period === 'month') params.set('month', month);
  if (category) params.set('category', category);
  if (brand) params.set('brand', brand);
  // The selects only offer valid values; the shared schema is the same rule the API applies.
  const valid = salesReportQuerySchema.safeParse(Object.fromEntries(params)).success;
  const fileName = `bha-sales-${period === 'month' ? `${year}-${month.padStart(2, '0')}` : year}.pdf`;

  const years = Array.from({ length: 5 }, (_, i) => String(thisYear - i));
  return (
    <>
      <h1 className={styles.title}>Reports</h1>
      <p className={styles.muted}>
        Sales report as a PDF, from stored order amounts in CAD. Cancelled orders are excluded and
        periods use UTC dates, like the sales history.
      </p>
      <section className={styles.panel} aria-labelledby="sales-report">
        <h2 id="sales-report" className={styles.panelTitle}>
          Sales report
        </h2>
        <fieldset className={styles.choiceGroup}>
          <legend className={styles.legend}>Period</legend>
          <Radio
            name="period"
            label="Month"
            checked={period === 'month'}
            onChange={() => setPeriod('month')}
          />
          <Radio
            name="period"
            label="Year"
            checked={period === 'year'}
            onChange={() => setPeriod('year')}
          />
        </fieldset>
        <div className={styles.reportFields}>
          <Select
            label="Year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            options={years.map((y) => ({ value: y, label: y }))}
          />
          {period === 'month' && (
            <Select
              label="Month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
            />
          )}
          <Select
            label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as CategorySlug | '');
              setBrand('');
            }}
            options={[
              { value: '', label: 'All categories' },
              ...CATEGORY_SLUGS.map((slug) => ({
                value: slug,
                label: CATEGORY_LABELS[slug].plural,
              })),
            ]}
          />
          <Select
            label="Brand"
            value={brand}
            disabled={brands.isPending}
            onChange={(e) => setBrand(e.target.value)}
            options={[
              { value: '', label: brands.isPending ? 'Loading brands' : 'All brands' },
              ...(brands.data ?? []).map((b) => ({ value: String(b.id), label: b.name })),
            ]}
          />
        </div>
        <div>
          {valid ? (
            // A native download: the API answers with the PDF as an attachment.
            <a
              href={salesReportUrl(params.toString())}
              download
              className={buttonClassName('primary')}
            >
              Download PDF
            </a>
          ) : (
            <Banner tone="danger" role="alert" title="Choose a valid period." />
          )}
        </div>
        <p className={styles.muted}>
          Saves {fileName} to this device. Category and brand filter the order lines; the PDF
          explains how totals are counted.
        </p>
        {brands.isError && (
          <Banner tone="warning" title="Brands could not be loaded.">
            The report still works for all brands.
          </Banner>
        )}
      </section>
    </>
  );
}
