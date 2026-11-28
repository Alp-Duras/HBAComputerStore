import type { Response } from 'express';
import PDFDocument from 'pdfkit';
import { formatMoney, PROVINCE_NAMES, type OrderAddressDto, type OrderDto } from '@bha/shared';

// Site colours (DESIGN.md tokens), the same as the sales report PDF.
const NAVY = '#0B0B45';
const AMBER = '#F5A400';
const INK = '#15162A';
const MUTED = '#5B5F70';
const LINE = '#DFE0E6';
const TINT = '#F3F3FA';
const DANGER = '#B42318';

const PAGE = { width: 612, height: 792 }; // US Letter, points
const MARGIN = 48;
const CONTENT = PAGE.width - MARGIN * 2;
const FOOTER_SPACE = 40;
const BOTTOM = PAGE.height - MARGIN - FOOTER_SPACE;
const ROW = 18;

const FOOTER_NOTE =
  'Simulated payment: no card was charged. Prices are CAD; converted prices are a fixed 2026-10-21 snapshot.';

const BRAND_LABELS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  other: 'Card',
};

const STATUS_LABELS: Record<OrderDto['status'], string> = {
  paid: 'Paid',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

type Doc = InstanceType<typeof PDFDocument>;

interface Column {
  label: string;
  width: number;
  align?: 'left' | 'right';
}

const COLUMNS: Column[] = [
  { label: 'Item', width: 186 },
  { label: 'SKU', width: 76 },
  { label: 'Price', width: 56 },
  { label: 'Qty', width: 32, align: 'right' },
  { label: 'Unit (CAD)', width: 76, align: 'right' },
  { label: 'Total (CAD)', width: 90, align: 'right' },
];
/** Columns from this index on hold numbers and money, which are never shortened. */
const FIRST_NUMERIC_COLUMN = 3;

/** Built-in Helvetica only encodes Windows-1252; anything else is replaced, not misprinted. */
function pdfText(value: string): string {
  return value.replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…€™ŒœŠšŽžŸƒ]/g, '?');
}

const money = (m: { cents: number; currency: 'CAD' }) => formatMoney(m);
const pad = (n: number) => String(n).padStart(2, '0');
function utcStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** Shortens text to fit `width` at the current font, with an ellipsis. */
function fit(doc: Doc, text: string, width: number): string {
  const clean = pdfText(text);
  if (doc.widthOfString(clean) <= width) return clean;
  let end = clean.length;
  while (end > 1 && doc.widthOfString(`${clean.slice(0, end)}…`) > width) end -= 1;
  return `${clean.slice(0, end)}…`;
}

/** Starts a new page when fewer than `needed` points are left above the footer. */
function ensureSpace(doc: Doc, needed: number): boolean {
  if (doc.y + needed <= BOTTOM) return false;
  doc.addPage();
  doc.rect(0, 0, PAGE.width, 4).fill(AMBER);
  doc.y = MARGIN;
  return true;
}

function header(doc: Doc, order: OrderDto): void {
  doc.rect(0, 0, PAGE.width, 92).fill(NAVY);
  doc.rect(0, 92, PAGE.width, 4).fill(AMBER);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(22).text('BHA', MARGIN, 26, {
    continued: true,
  });
  doc.font('Helvetica').text(' Computer Parts');
  doc.font('Helvetica-Bold').fontSize(14).text('Invoice', MARGIN, 58);
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(order.orderNumber, MARGIN, 30, { width: CONTENT, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(10)
    .text(`Placed ${utcStamp(order.placedAt)}`, MARGIN, 50, { width: CONTENT, align: 'right' })
    .text(`Status: ${STATUS_LABELS[order.status]}`, MARGIN, 64, { width: CONTENT, align: 'right' });
  doc.y = 116;
}

function addressLines(a: OrderAddressDto): string[] {
  return [
    a.fullName,
    a.line1,
    ...(a.line2 ? [a.line2] : []),
    `${a.city}, ${PROVINCE_NAMES[a.province]} ${a.postalCode}`,
    'Canada',
    ...(a.phone ? [a.phone] : []),
  ].map(pdfText);
}

/** Ship to, bill to and payment side by side. */
function parties(doc: Doc, order: OrderDto): void {
  const width = CONTENT / 3;
  const top = doc.y;
  const card = order.payment.brand
    ? `${BRAND_LABELS[order.payment.brand] ?? 'Card'} ending ${order.payment.last4 ?? '????'}`
    : 'Card details not recorded';
  const blocks: [string, string[]][] = [
    ['Ship to', addressLines(order.shippingAddress)],
    ['Bill to', addressLines(order.billingAddress)],
    [
      'Payment and shipping',
      [
        card,
        'Simulated payment',
        `${order.totals.shippingMethod === 'express' ? 'Express' : 'Regular'} shipping`,
      ],
    ],
  ];
  let bottom = top;
  blocks.forEach(([title, lines], i) => {
    const x = MARGIN + i * width;
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9).text(title, x, top, { width: width - 12 });
    doc.fillColor(INK).font('Helvetica').fontSize(9);
    // Addresses wrap rather than being shortened: every character matters for delivery.
    for (const line of lines) doc.text(line, x, doc.y, { width: width - 12 });
    bottom = Math.max(bottom, doc.y);
  });
  doc.y = bottom + 18;
}

function tableHeader(doc: Doc): void {
  let x = MARGIN;
  const y = doc.y;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(NAVY);
  for (const c of COLUMNS) {
    doc.text(c.label, x + 4, y + 5, { width: c.width - 8, align: c.align ?? 'left', lineBreak: false });
    x += c.width;
  }
  doc
    .moveTo(MARGIN, y + ROW)
    .lineTo(MARGIN + CONTENT, y + ROW)
    .lineWidth(1.5)
    .strokeColor(NAVY)
    .stroke();
  doc.y = y + ROW + 2;
}

/** The order lines as charged; the header repeats on every new page. */
function lines(doc: Doc, order: OrderDto): void {
  ensureSpace(doc, ROW * 3);
  tableHeader(doc);
  order.lines.forEach((line, i) => {
    if (ensureSpace(doc, ROW)) tableHeader(doc);
    const y = doc.y;
    if (i % 2 === 1) doc.rect(MARGIN, y, CONTENT, ROW).fill(TINT);
    const cells = [
      line.name,
      line.sku,
      line.priceBasis === 'store_set' ? 'Store price' : 'Converted',
      String(line.quantity),
      money(line.unitPrice),
      money(line.lineTotal),
    ];
    let x = MARGIN;
    doc.font('Helvetica').fontSize(8.5).fillColor(INK);
    cells.forEach((cell, c) => {
      const col = COLUMNS[c]!;
      const shown = c >= FIRST_NUMERIC_COLUMN ? cell : fit(doc, cell, col.width - 8);
      doc.text(shown, x + 4, y + 5, {
        width: col.width - 8,
        align: col.align ?? 'left',
        lineBreak: false,
      });
      x += col.width;
    });
    doc
      .moveTo(MARGIN, y + ROW)
      .lineTo(MARGIN + CONTENT, y + ROW)
      .lineWidth(0.5)
      .strokeColor(LINE)
      .stroke();
    doc.y = y + ROW;
  });
}

/** Subtotal to total, right-aligned, exactly as stored on the order. */
function totals(doc: Doc, order: OrderDto): void {
  const t = order.totals;
  const rows: [string, string][] = [['Subtotal', money(t.subtotal)]];
  if (t.discount.cents > 0) rows.push(['Discount', `-${money(t.discount)}`]);
  rows.push([
    `${t.shippingMethod === 'express' ? 'Express' : 'Regular'} shipping`,
    t.shipping.cents === 0 ? 'Free' : money(t.shipping),
  ]);
  for (const tax of t.taxLines) {
    // The stored label already carries the rate, e.g. "HST (ON) 13%".
    rows.push([`${tax.label} on ${money(tax.taxableBase)}`, money(tax.amount)]);
  }
  const labelX = MARGIN + CONTENT - 300;
  ensureSpace(doc, (rows.length + 2) * 16 + 20);
  doc.y += 12;
  doc.font('Helvetica').fontSize(9).fillColor(INK);
  for (const [label, value] of rows) {
    const y = doc.y;
    doc.text(pdfText(label), labelX, y, { width: 200, lineBreak: false });
    doc.text(value, labelX + 200, y, { width: 100, align: 'right', lineBreak: false });
    doc.y = y + 15;
  }
  const y = doc.y + 2;
  doc
    .moveTo(labelX, y)
    .lineTo(MARGIN + CONTENT, y)
    .lineWidth(1.5)
    .strokeColor(NAVY)
    .stroke();
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(12);
  doc.text('Total (CAD)', labelX, y + 8, { width: 200, lineBreak: false });
  doc.text(money(t.total), labelX + 200, y + 8, { width: 100, align: 'right', lineBreak: false });
  doc.y = y + 30;
  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(7.5)
    .text(`Tax rates version ${pdfText(t.taxRatesVersion)}, applied by shipping province.`, labelX, doc.y, {
      width: 300,
      align: 'right',
    });
}

function cancellation(doc: Doc, order: OrderDto): void {
  if (!order.cancellation) return;
  ensureSpace(doc, 50);
  doc.y += 14;
  doc
    .fillColor(DANGER)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text(`Cancelled ${utcStamp(order.cancellation.cancelledAt)}`, MARGIN, doc.y);
  doc
    .fillColor(INK)
    .font('Helvetica')
    .fontSize(9)
    .text(
      `A simulated refund of ${money(order.cancellation.refund)} was recorded. No money was moved.`,
      MARGIN,
      doc.y,
    );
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
    doc.text(FOOTER_NOTE, MARGIN, y, { width: CONTENT - 70, lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, MARGIN, y, {
      width: CONTENT,
      align: 'right',
      lineBreak: false,
    });
    doc.page.margins.bottom = bottom;
  }
}

/** Sends invoice bytes as a download. Order numbers are validated as `BHA-\d+`, so the name is safe. */
export function sendInvoice(res: Response, orderNumber: string, pdf: Buffer): void {
  res
    .status(200)
    .set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="bha-invoice-${orderNumber}.pdf"`,
      'Cache-Control': 'no-store',
    })
    .send(pdf);
}

/** Renders an order's invoice from its stored amounts as PDF bytes. Nothing is recomputed. */
export function renderInvoicePdf(order: OrderDto): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'LETTER',
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `BHA Computer Parts invoice ${order.orderNumber}`,
      Author: 'BHA Computer Parts',
      Subject: 'Invoice',
    },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  header(doc, order);
  parties(doc, order);
  lines(doc, order);
  totals(doc, order);
  cancellation(doc, order);
  footers(doc);
  doc.end();
  return done;
}
