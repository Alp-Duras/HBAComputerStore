import { CATEGORY_LABELS, type CategorySlug, type SalesReportQuery } from '@bha/shared';
import type {
  ReportGroupRow,
  ReportOrderRow,
  ReportProductRow,
  SalesReportDao,
  SalesReportFilter,
} from '../../dao/sales-report-dao';
import { notFound } from '../../errors/app-error';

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

/** Everything the PDF shows, computed from stored order amounts (F-35). */
export interface SalesReportData {
  title: string;
  periodLabel: string;
  /** Inclusive start and exclusive end, SQLite UTC datetimes. */
  from: string;
  to: string;
  filters: {
    category: { slug: CategorySlug; name: string } | null;
    brand: { id: number; name: string } | null;
  };
  /** True when a category or brand restricts the order lines. */
  lineFiltered: boolean;
  summary: {
    revenueCents: number;
    merchandiseCents: number;
    orders: number;
    units: number;
    averageOrderCents: number;
  };
  breakdownBy: 'category' | 'brand';
  breakdown: ReportGroupRow[];
  topProducts: ReportProductRow[];
  orders: ReportOrderRow[];
  generatedAt: Date;
  generatedBy: string;
  fileName: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The admin sales report's figures (T-8.7). The PDF layout lives in `sales-report-pdf.ts`. */
export class SalesReportService {
  constructor(private readonly dao: SalesReportDao) {}

  /** Report data for a month or a year, optionally limited to a category and/or a brand. */
  build(query: SalesReportQuery, generatedBy: string, now = new Date()): SalesReportData {
    const { year } = query;
    const month = query.period === 'month' ? query.month! : null;
    const from = month ? `${year}-${pad(month)}-01 00:00:00` : `${year}-01-01 00:00:00`;
    const to = month
      ? month === 12
        ? `${year + 1}-01-01 00:00:00`
        : `${year}-${pad(month + 1)}-01 00:00:00`
      : `${year + 1}-01-01 00:00:00`;

    let brand: SalesReportData['filters']['brand'] = null;
    if (query.brand !== undefined) {
      const name = this.dao.brandName(query.brand);
      if (!name) throw notFound('This brand is not in the catalog.');
      brand = { id: query.brand, name };
    }
    const category = query.category
      ? { slug: query.category, name: CATEGORY_LABELS[query.category].plural }
      : null;
    const filter: SalesReportFilter = { from, to, category: query.category, brandId: query.brand };

    const orders = this.dao.orders(filter);
    const lineFiltered = category !== null || brand !== null;
    const revenueCents = orders.reduce((sum, o) => sum + o.totalCents, 0);
    // Merchandise is the stored subtotal, or only the matching lines' totals when filtered.
    const merchandiseCents = orders.reduce(
      (sum, o) => sum + (lineFiltered ? o.matchingMerchandiseCents : o.subtotalCents),
      0,
    );
    const units = orders.reduce((sum, o) => sum + o.matchingUnits, 0);
    const breakdownBy = category ? 'brand' : 'category';

    const periodLabel = month ? `${MONTHS[month - 1]} ${year}` : `${year}`;
    return {
      title: 'Sales report',
      periodLabel,
      from,
      to,
      filters: { category, brand },
      lineFiltered,
      summary: {
        revenueCents,
        merchandiseCents,
        orders: orders.length,
        units,
        averageOrderCents: orders.length > 0 ? Math.round(revenueCents / orders.length) : 0,
      },
      breakdownBy,
      breakdown: this.dao.breakdown(filter, breakdownBy),
      topProducts: this.dao.topProducts(filter, 10),
      orders,
      generatedAt: now,
      generatedBy,
      fileName: `bha-sales-${month ? `${year}-${pad(month)}` : year}.pdf`,
    };
  }
}
