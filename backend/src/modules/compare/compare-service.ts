import {
  CATEGORY_LABELS,
  CATEGORY_SPEC_NAMES,
  FACET_REGISTRY,
  specLabel,
  type CategorySlug,
  type CompareCellDto,
  type CompareDto,
  type CompareRowDto,
} from '@bha/shared';
import type { ProductDao, SpecRow } from '../../dao/product-dao';
import { AppError, notFound } from '../../errors/app-error';
import type { CatalogService } from '../catalog/catalog-service';

/** Best-value indexes for a directional row; none for ties, missing numbers or mixed units. */
export function bestIndexes(
  values: (CompareCellDto | null)[],
  better: 'higher' | 'lower' | null,
): number[] {
  if (!better) return [];
  const numeric = values.flatMap((v, i) =>
    v && v.valueNum !== null ? [{ i, n: v.valueNum, unit: v.unit }] : [],
  );
  if (numeric.length < 2) return [];
  if (new Set(numeric.map((v) => v.unit)).size > 1) return [];
  const target =
    better === 'higher'
      ? Math.max(...numeric.map((v) => v.n))
      : Math.min(...numeric.map((v) => v.n));
  const best = numeric.filter((v) => v.n === target).map((v) => v.i);
  // A tie across every listed value is not a "best" (nothing stands out).
  return best.length === numeric.length ? [] : best;
}

/** Side-by-side comparison of 2–4 products of one category (F-12). */
export class CompareService {
  constructor(
    private readonly products: ProductDao,
    private readonly catalog: CatalogService,
  ) {}

  /** Products in the requested order with every spec aligned by the category's verified names. */
  compare(ids: number[]): CompareDto {
    const found = new Map(this.products.findByIds(ids).map((item) => [item.id, item]));
    const items = ids.map((id) => found.get(id));
    if (items.some((item) => !item || !item.isActive)) {
      throw notFound('One of these parts is not in the catalog any more.');
    }
    const ordered = items.filter((item) => item !== undefined);
    const categories = new Set(ordered.map((item) => item.categorySlug));
    if (categories.size > 1) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Compare holds one category at a time. Choose parts of the same category.',
        { details: [{ path: 'query.ids', message: 'Mixed categories.' }] },
      );
    }
    const category = ordered[0]!.categorySlug;
    const specs = this.products.specsForMany(ids);
    return {
      category: { slug: category, name: CATEGORY_LABELS[category].plural },
      products: this.catalog.summaries(ordered),
      rows: buildRows(category, ids, specs),
    };
  }
}

function buildRows(category: CategorySlug, ids: number[], specs: SpecRow[]): CompareRowDto[] {
  const order = CATEGORY_SPEC_NAMES[category];
  const rank = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
  const names = [...new Set(specs.map((s) => s.specName))].sort(
    (a, b) => rank(a) - rank(b) || a.localeCompare(b),
  );
  return names.map((name) => {
    const values = ids.map((id): CompareCellDto | null => {
      const spec = specs.find((s) => s.productId === id && s.specName === name);
      return spec ? { valueText: spec.valueText, valueNum: spec.valueNum, unit: spec.unit } : null;
    });
    const better = FACET_REGISTRY[category].find((f) => f.specName === name)?.better ?? null;
    const first = values[0];
    return {
      name,
      label: specLabel(name),
      better,
      values,
      best: bestIndexes(values, better),
      allEqual: values.every(
        (v) => v !== null && first !== null && v.valueText === first!.valueText,
      ),
    };
  });
}
