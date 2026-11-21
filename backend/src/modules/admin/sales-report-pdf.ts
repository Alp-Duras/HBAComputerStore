import PDFDocument from 'pdfkit';
import { formatMoney } from '@bha/shared';
import type { SalesReportData } from './sales-report-service';

// Site colours (DESIGN.md tokens): navy-900, Signal Amber, ink-900, ink-600, line-200, navy-50.
const NAVY = '#0B0B45';
const AMBER = '#F5A400';
const INK = '#15162A';
const MUTED = '#5B5F70';
const LINE = '#DFE0E6';
const TINT = '#F3F3FA';

const PAGE = { width: 612, height: 792 }; // US Letter, points
const MARGIN = 48;
const CONTENT = PAGE.width - MARGIN * 2;
const FOOTER_SPACE = 40;
const BOTTOM = PAGE.height - MARGIN - FOOTER_SPACE;

const FOOTER_NOTE =
  'Simulated payments. Prices are CAD; catalog prices are a fixed 2026-10-21 conversion snapshot.';

type Doc = InstanceType<typeof PDFDocument>;

/**
 * The built-in Helvetica fonts only encode Windows-1252, so anything outside it (rare in names)
 * is replaced instead of printing garbage.
 */
function pdfText(value: string): string {
  return value.replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…€™]/g, '?');
}

const cad = (cents: number) => formatMoney({ cents, currency: 'CAD' });
const pad = (n: number) => String(n).padStart(2, '0');
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;

/** Shortens text to fit `width` at the current font, with an ellipsis. */
function fit(doc: Doc, text: string, width: number): string {
  const clean = pdfText(text);
  if (doc.widthOfString(clean) <= width) return clean;
  let end = clean.length;
  while (end > 1 && doc.widthOfString(`${clean.slice(0, end)}…`) > width) end -= 1;
  return `${clean.slice(0, end)}…`;
}

interface Column {
  label: string;
  width: number;
  align?: 'left' | 'right';
}

function header(doc: Doc, data: SalesReportData): void {
  doc.rect(0, 0, PAGE.width, 92).fill(NAVY);
  doc.rect(0, 92, PAGE.width, 4).fill(AMBER);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(22).text('BHA', MARGIN, 26, {
    continued: true,
  });
  doc.font('Helvetica').text(' Computer Parts');
  doc.font('Helvetica-Bold').fontSize(14).text(data.title, MARGIN, 58);
  doc
    .font('Helvetica')
    .fontSize(11)
    .text(pdfText(data.periodLabel), MARGIN, 30, { width: CONTENT, align: 'right' });
  doc.y = 112;
}

function sectionTitle(doc: Doc, title: string): void {
  ensureSpace(doc, 60);
  doc.moveDown(0.8);
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(12).text(title, MARGIN, doc.y);
  doc.moveDown(0.3);
}

/** Starts a new page when fewer than `needed` points are left above the footer. */
function ensureSpace(doc: Doc, needed: number): boolean {
  if (doc.y + needed <= BOTTOM) return false;
  doc.addPage();
  doc.rect(0, 0, PAGE.width, 4).fill(AMBER);
  doc.y = MARGIN;
  return true;
}

function tableHeader(doc: Doc, columns: Column[]): void {
  let x = MARGIN;
  const y = doc.y;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(NAVY);
  for (const c of columns) {
    doc.text(c.label, x + 4, y + 5, {
      width: c.width - 8,
      align: c.align ?? 'left',
      lineBreak: false,
    });
    x += c.width;
  }
  doc
    .moveTo(MARGIN, y + 18)
    .lineTo(MARGIN + CONTENT, y + 18)
    .lineWidth(1.5)
    .strokeColor(NAVY)
    .stroke();
  doc.y = y + 20;
}

/** A ruled table with right-aligned figures; the header repeats on every new page. */
function table(doc: Doc, columns: Column[], rows: string[][]): void {
  const rowHeight = 17;
  ensureSpace(doc, rowHeight * 3);
  tableHeader(doc, columns);
  rows.forEach((row, i) => {
    if (ensureSpace(doc, rowHeight)) tableHeader(doc, columns);
    const y = doc.y;
    if (i % 2 === 1) doc.rect(MARGIN, y, CONTENT, rowHeight).fill(TINT);
    let x = MARGIN;
    doc.font('Helvetica').fontSize(8.5).fillColor(INK);
    row.forEach((cell, c) => {
      const col = columns[c]!;
      doc.text(fit(doc, cell, col.width - 8), x + 4, y + 5, {
        width: col.width - 8,
        align: col.align ?? 'left',
        lineBreak: false,
      });
      x += col.width;
    });
    doc
      .moveTo(MARGIN, y + rowHeight)
      .lineTo(MARGIN + CONTENT, y + rowHeight)
      .lineWidth(0.5)
      .strokeColor(LINE)
      .stroke();
    doc.y = y + rowHeight;
  });
}

function summary(doc: Doc, data: SalesReportData): void {
  const s = data.summary;
  const cells: [string, string][] = [
    [data.lineFiltered ? 'Matching revenue' : 'Revenue', cad(s.revenueCents)],
    [data.lineFiltered ? 'Matching merchandise' : 'Merchandise subtotal', cad(s.merchandiseCents)],
    ['Orders', s.orders.toLocaleString('en-CA')],
    ['Units', s.units.toLocaleString('en-CA')],
    ['Average order value', cad(s.averageOrderCents)],
  ];
  const width = CONTENT / cells.length;
  const y = doc.y + 4;
  doc.rect(MARGIN, y, CONTENT, 46).lineWidth(0.5).strokeColor(LINE).stroke();
  cells.forEach(([label, value], i) => {
    const x = MARGIN + i * width;
    if (i > 0)
      doc
        .moveTo(x, y)
        .lineTo(x, y + 46)
        .strokeColor(LINE)
        .stroke();
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(MUTED)
      .text(fit(doc, label, width - 16), x + 8, y + 8, {
        width: width - 16,
        lineBreak: false,
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(NAVY)
      .text(fit(doc, value, width - 16), x + 8, y + 22, {
        width: width - 16,
        lineBreak: false,
      });
  });
  doc.y = y + 54;
}

function footers(doc: Doc): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // Writing below the bottom margin would otherwise start a new page.
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = PAGE.height - MARGIN + 8;
    doc
      .moveTo(MARGIN, y - 6)
      .lineTo(MARGIN + CONTENT, y - 6)
      .lineWidth(0.5)
      .strokeColor(LINE)
      .stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(MUTED);
    doc.text(FOOTER_NOTE, MARGIN, y, { width: CONTENT - 80, lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, MARGIN, y, {
      width: CONTENT,
      align: 'right',
      lineBreak: false,
    });
    doc.page.margins.bottom = bottom;
  }
}

/** Renders the sales report as PDF bytes (pdfkit, built-in Helvetica, site colours). */
export function renderSalesReportPdf(data: SalesReportData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'LETTER',
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `BHA Computer Parts sales report, ${data.periodLabel}`,
      Author: 'BHA Computer Parts',
      Subject: 'Sales report',
    },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  header(doc, data);
  const filters = [
    data.filters.category ? `Category: ${data.filters.category.name}` : 'All categories',
    data.filters.brand ? `Brand: ${data.filters.brand.name}` : 'all brands',
  ].join(', ');
  doc.fillColor(INK).font('Helvetica').fontSize(9);
  doc.text(
    `Period: ${data.periodLabel} (UTC dates)    Filters: ${pdfText(filters)}`,
    MARGIN,
    doc.y,
  );
  doc
    .fillColor(MUTED)
    .text(`Generated ${utcStamp(data.generatedAt)} by ${pdfText(data.generatedBy)}`);
  doc.moveDown(0.4);
  doc
    .fillColor(MUTED)
    .fontSize(8)
    .text(
      'Amounts are the stored order amounts in CAD as charged; revenue includes tax and shipping. ' +
        'Cancelled orders are excluded.' +
        (data.lineFiltered
          ? ' The category and brand filters apply to order lines: units, merchandise, the breakdown ' +
            'and top products count matching lines only, while revenue, average order value and the ' +
            'order list show whole orders that contain at least one matching line.'
          : ''),
      MARGIN,
      doc.y,
      { width: CONTENT },
    );
  doc.moveDown(0.6);

  sectionTitle(doc, 'Summary');
  summary(doc, data);

  if (data.orders.length === 0) {
    doc.moveDown(1);
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(13).text('No sales in this period', MARGIN);
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(9)
      .text('No order matched the period and filters above.');
  } else {
    sectionTitle(doc, data.breakdownBy === 'category' ? 'By category' : 'By brand');
    table(
      doc,
      [
        { label: data.breakdownBy === 'category' ? 'Category' : 'Brand', width: 296 },
        { label: 'Units', width: 80, align: 'right' },
        { label: 'Merchandise (CAD)', width: 140, align: 'right' },
      ],
      data.breakdown.map((r) => [
        r.label,
        r.units.toLocaleString('en-CA'),
        cad(r.merchandiseCents),
      ]),
    );

    sectionTitle(doc, 'Top 10 products by units');
    table(
      doc,
      [
        { label: '#', width: 24, align: 'right' },
        { label: 'Product', width: 272 },
        { label: 'SKU', width: 80 },
        { label: 'Units', width: 50, align: 'right' },
        { label: 'Merchandise (CAD)', width: 90, align: 'right' },
      ],
      data.topProducts.map((p, i) => [
        String(i + 1),
        p.name,
        p.sku,
        p.units.toLocaleString('en-CA'),
        cad(p.merchandiseCents),
      ]),
    );

    sectionTitle(doc, data.lineFiltered ? 'Orders with matching items' : 'Orders');
    table(
      doc,
      [
        { label: 'Order', width: 88 },
        { label: 'Date (UTC)', width: 96 },
        { label: 'Customer', width: 172 },
        { label: data.lineFiltered ? 'Matching items' : 'Items', width: 70, align: 'right' },
        { label: 'Order total (CAD)', width: 90, align: 'right' },
      ],
      data.orders.map((o) => [
        o.orderNumber,
        o.placedAt.slice(0, 16),
        o.customer,
        o.matchingUnits.toLocaleString('en-CA'),
        cad(o.totalCents),
      ]),
    );
  }

  footers(doc);
  doc.end();
  return done;
}
