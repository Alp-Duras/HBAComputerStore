import { CONVERSION_SNAPSHOT } from '@bha/shared';
import type { Db } from '../../db/database';

/**
 * SETUP-ONLY code (ADR-027). This is the only place in the application that converts EUR to CAD.
 * It is imported by db:setup and its tests, never by the request path.
 */
export const SNAPSHOT_RATE_MICROS = 1_578_500;

/** cad = floor((eur × rate_micros + 500,000) / 1,000,000): integer round-half-up to the cent. */
export function convertEurCentsToCad(
  eurCents: number,
  rateMicros: number = SNAPSHOT_RATE_MICROS,
): number {
  if (!Number.isSafeInteger(eurCents) || eurCents < 0) {
    throw new RangeError(`EUR cents must be a non-negative integer, got ${eurCents}.`);
  }
  return Math.floor((eurCents * rateMicros + 500_000) / 1_000_000);
}

export interface SnapshotReport {
  rows: number;
  verified: number;
}

/**
 * Inserts the one immutable `pricing_snapshot` row and a `catalog_prices` row for every priced
 * catalog product, then verifies every stored value against the catalog with the same integer
 * formula evaluated by SQLite. Must run inside the caller's setup transaction.
 */
export function buildPricingSnapshot(db: Db): SnapshotReport {
  db.prepare(
    `INSERT INTO main.pricing_snapshot
       (pricing_snapshot_id, base_currency, quote_currency, rate_micros, source_label, source_reference, effective_date)
     VALUES (1, 'EUR', 'CAD', ?, ?, ?, ?)`,
  ).run(
    SNAPSHOT_RATE_MICROS,
    CONVERSION_SNAPSHOT.sourceLabel,
    CONVERSION_SNAPSHOT.sourceReference ?? '',
    CONVERSION_SNAPSHOT.effectiveDate,
  );

  const priced = db
    .prepare(
      `SELECT product_id, price_cents FROM catalog.products
       WHERE price_cents IS NOT NULL AND currency = 'EUR' ORDER BY product_id`,
    )
    .all() as unknown as { product_id: number; price_cents: number }[];

  const insert = db.prepare(
    `INSERT INTO main.catalog_prices (product_id, pricing_snapshot_id, source_price_eur_cents, cad_price_cents)
     VALUES (?, 1, ?, ?)`,
  );
  for (const row of priced) {
    insert.run(row.product_id, row.price_cents, convertEurCentsToCad(row.price_cents));
  }

  const check = db
    .prepare(
      `SELECT count(*) AS verified FROM main.catalog_prices cp
       JOIN catalog.products p ON p.product_id = cp.product_id
       WHERE cp.source_price_eur_cents = p.price_cents
         AND cp.cad_price_cents = (p.price_cents * CAST(? AS INTEGER) + 500000) / 1000000`,
    )
    // node:sqlite binds JS numbers as REAL; the CAST keeps SQLite's division integral.
    .get(SNAPSHOT_RATE_MICROS) as { verified: number };

  if (check.verified !== priced.length) {
    throw new Error(
      `Pricing snapshot verification failed: ${check.verified} of ${priced.length} rows match the catalog.`,
    );
  }
  return { rows: priced.length, verified: check.verified };
}
