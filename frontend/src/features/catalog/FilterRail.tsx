import {
  CATEGORY_LABELS,
  FACET_REGISTRY,
  formatMoney,
  parseRange,
  STOCK_PRESETS,
  type CategorySlug,
  type StockPreset,
  type FacetDto,
  type ProductListMeta,
} from '@bha/shared';
import { Disclosure } from '../../components/Disclosure';
import { FacetGroup } from '../../components/FacetGroup';
import { RangeFacet, type RangeValue } from '../../components/RangeFacet';
import type { AppliedChip } from '../../components/AppliedFilters';
import { facetValueLabel, formatBound, quickThresholds } from '../../lib/facet-format';
import type { ListingParams } from './use-listing-params';
import styles from './FilterRail.module.css';

const PRICE_CHIPS_DOLLARS = [100, 250, 500, 1000];

const STOCK_LABELS: Record<StockPreset, string> = { in: 'In stock', out: 'Out of stock' };

/** Selected stock presets; the legacy `availability=purchasable` link means In stock. */
function selectedStock(params: URLSearchParams): StockPreset[] {
  const values = new Set(params.getAll('stock'));
  if (params.get('availability') === 'purchasable') values.add('in');
  return STOCK_PRESETS.filter((s) => values.has(s));
}

/** Writes the stock selection and drops the legacy alias so the URL has one source. */
function setStock(listing: ListingParams, values: StockPreset[]) {
  listing.update((next) => {
    next.delete('availability');
    next.delete('stock');
    for (const v of values) next.append('stock', v);
  });
}

function rangeParam(range: RangeValue | null): string | null {
  if (!range) return null;
  return `${range.min ?? ''}..${range.max ?? ''}`;
}

function rangeText(
  range: RangeValue,
  unit: string | null,
  format: (n: number) => string = formatBound,
): string {
  const u = unit ? ` ${unit}` : '';
  if (range.min !== undefined && range.max !== undefined)
    return `${format(range.min)} to ${format(range.max)}${u}`;
  if (range.min !== undefined) return `${format(range.min)}${u} or more`;
  return `up to ${format(range.max!)}${u}`;
}

const dollars = (cents: number) => formatMoney({ cents, currency: 'CAD' });

export interface FilterRailProps {
  meta: ProductListMeta | undefined;
  category: CategorySlug | undefined;
  /** Products in the category, for coverage notes ("Listed for 751 of 1,437 CPUs"). */
  categoryTotal: number | undefined;
  /** Hide the brand group on brand pages. */
  brandFixed?: boolean;
  listing: ListingParams;
}

/**
 * The filter rail (DESIGN.md §7.2): Stock, Price, Brand, then the category facets in registry
 * order.
 */
export function FilterRail({
  meta,
  category,
  categoryTotal,
  brandFixed = false,
  listing,
}: FilterRailProps) {
  const { params, set } = listing;
  const selectedBrands = params.getAll('brand');
  const stock = selectedStock(params);
  const facets = meta?.facets ?? [];
  const minCents = params.get('minPrice');
  const maxCents = params.get('maxPrice');
  const priceValue: RangeValue = {
    ...(minCents !== null && { min: Number(minCents) / 100 }),
    ...(maxCents !== null && { max: Number(maxCents) / 100 }),
  };

  return (
    <div className={styles.rail}>
      <Disclosure
        title="Stock"
        defaultOpen
        badge={stock.length ? `${stock.length} selected` : undefined}
      >
        <FacetGroup
          name="Stock"
          options={STOCK_PRESETS.map((s) => ({
            value: s,
            label: STOCK_LABELS[s],
            count: meta?.stock[s] ?? 0,
          }))}
          selected={stock}
          onToggle={(value, checked) =>
            setStock(
              listing,
              STOCK_PRESETS.filter((s) => (s === value ? checked : stock.includes(s))),
            )
          }
        />
      </Disclosure>

      <Disclosure title="Price" defaultOpen badge={minCents || maxCents ? '1 set' : undefined}>
        <RangeFacet
          name="Price"
          unit={null}
          prefix="$"
          bounds={{
            min: meta?.price.min != null ? Math.floor(meta.price.min / 100) : null,
            max: meta?.price.max != null ? Math.ceil(meta.price.max / 100) : null,
          }}
          value={priceValue}
          onChange={(range) =>
            listing.update((next) => {
              next.delete('minPrice');
              next.delete('maxPrice');
              // The inputs are in dollars; the API filters on CAD cents (TS-PRICE-4).
              if (range?.min !== undefined)
                next.set('minPrice', String(Math.round(range.min * 100)));
              if (range?.max !== undefined)
                next.set('maxPrice', String(Math.round(range.max * 100)));
            })
          }
          chips={PRICE_CHIPS_DOLLARS.filter(
            (d) => meta?.price.max == null || d * 100 < meta.price.max,
          ).map((d) => ({
            label: `Under ${dollars(d * 100).replace('.00', '')}`,
            value: { max: d },
          }))}
          note="CAD prices as shown, including converted catalog prices."
        />
      </Disclosure>

      {!brandFixed && (meta?.brands.length ?? 0) > 0 && (
        <Disclosure
          title="Brand"
          defaultOpen
          badge={selectedBrands.length ? `${selectedBrands.length} selected` : undefined}
        >
          <FacetGroup
            name="Brand"
            options={(meta?.brands ?? []).map((b) => ({
              value: String(b.id),
              label: b.name,
              count: b.count,
            }))}
            selected={selectedBrands}
            onToggle={(value, checked) =>
              set(
                'brand',
                checked ? [...selectedBrands, value] : selectedBrands.filter((v) => v !== value),
              )
            }
          />
        </Disclosure>
      )}

      {category &&
        facets.map((facet, index) => (
          <FacetSection
            key={facet.key}
            facet={facet}
            category={category}
            categoryTotal={categoryTotal}
            defaultOpen={index < 2}
            listing={listing}
          />
        ))}
    </div>
  );
}

function FacetSection({
  facet,
  category,
  categoryTotal,
  defaultOpen,
  listing,
}: {
  facet: FacetDto;
  category: CategorySlug;
  categoryTotal: number | undefined;
  defaultOpen: boolean;
  listing: ListingParams;
}) {
  const { params, set } = listing;
  const def = FACET_REGISTRY[category].find((f) => f.key === facet.key);
  if (facet.kind === 'multi') {
    const selected = params.getAll(`f_${facet.key}`);
    if (facet.values.length === 0 && selected.length === 0) return null;
    return (
      <Disclosure
        title={facet.label}
        defaultOpen={defaultOpen || selected.length > 0}
        badge={selected.length ? `${selected.length} selected` : undefined}
      >
        <FacetGroup
          name={facet.label}
          options={facet.values.map((v) => ({
            value: v.value,
            label: facetValueLabel(v.value, facet.unit),
            count: v.count,
          }))}
          selected={selected}
          onToggle={(value, checked) =>
            set(
              `f_${facet.key}`,
              checked ? [...selected, value] : selected.filter((v) => v !== value),
            )
          }
        />
      </Disclosure>
    );
  }
  const raw = params.get(`r_${facet.key}`);
  const current = (raw && parseRange(raw)) || {};
  if (facet.coverage === 0 && !raw) return null;
  const plural = CATEGORY_LABELS[category].plural.toLowerCase();
  const notes: string[] = [];
  if (categoryTotal && facet.coverage < categoryTotal * 0.9) {
    notes.push(
      `Listed for ${facet.coverage.toLocaleString('en-CA')} of ${categoryTotal.toLocaleString('en-CA')} ${plural}.`,
    );
  }
  if (def?.note) notes.push(def.note);
  return (
    <Disclosure
      title={facet.label}
      defaultOpen={defaultOpen || raw !== null}
      badge={raw ? '1 set' : undefined}
    >
      <RangeFacet
        name={facet.label}
        unit={facet.unit}
        bounds={{ min: facet.min, max: facet.max }}
        value={current}
        onChange={(range) => set(`r_${facet.key}`, rangeParam(range), { replace: true })}
        chips={quickThresholds(facet.min, facet.max).map((n) => ({
          label: `${formatBound(n)}${facet.unit ? ` ${facet.unit}` : ''}+`,
          value: { min: n },
        }))}
        note={notes.join(' ') || null}
      />
    </Disclosure>
  );
}

/** Removable chips for every active filter, labelled with names from the listing meta. */
export function appliedChips(
  meta: ProductListMeta | undefined,
  category: CategorySlug | undefined,
  listing: ListingParams,
): AppliedChip[] {
  const { params, set, update } = listing;
  const chips: AppliedChip[] = [];
  const stock = selectedStock(params);
  for (const s of stock) {
    chips.push({
      id: `stock-${s}`,
      label: STOCK_LABELS[s],
      onRemove: () =>
        setStock(
          listing,
          stock.filter((x) => x !== s),
        ),
    });
  }
  const min = params.get('minPrice');
  const max = params.get('maxPrice');
  if (min !== null || max !== null) {
    chips.push({
      id: 'price',
      label: `Price: ${rangeText(
        { ...(min !== null && { min: Number(min) }), ...(max !== null && { max: Number(max) }) },
        null,
        dollars,
      )}`,
      onRemove: () =>
        update((next) => {
          next.delete('minPrice');
          next.delete('maxPrice');
        }),
    });
  }
  const brands = params.getAll('brand');
  for (const id of brands) {
    const name = meta?.brands.find((b) => String(b.id) === id)?.name ?? `Brand ${id}`;
    chips.push({
      id: `brand-${id}`,
      label: `Brand: ${name}`,
      onRemove: () =>
        set(
          'brand',
          brands.filter((b) => b !== id),
        ),
    });
  }
  if (!category) return chips;
  for (const def of FACET_REGISTRY[category]) {
    if (def.kind === 'multi') {
      const values = params.getAll(`f_${def.key}`);
      for (const v of values) {
        chips.push({
          id: `f-${def.key}-${v}`,
          label: `${def.label}: ${facetValueLabel(v, def.unit)}`,
          onRemove: () =>
            set(
              `f_${def.key}`,
              values.filter((x) => x !== v),
            ),
        });
      }
    } else {
      const raw = params.get(`r_${def.key}`);
      const range = raw ? parseRange(raw) : null;
      if (range) {
        chips.push({
          id: `r-${def.key}`,
          label: `${def.label}: ${rangeText(range, def.unit)}`,
          onRemove: () => set(`r_${def.key}`, null),
        });
      }
    }
  }
  return chips;
}
