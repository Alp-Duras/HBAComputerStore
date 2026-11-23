import process from 'node:process';
import path from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  CATEGORY_SLUGS,
  DEFAULT_PAGE_SIZE,
  createReviewSchema,
  passwordSchema,
  type CategorySlug,
  type OrderAddressDto,
} from '@bha/shared';
import { databasePathsFromEnv } from '../src/config/config';
import { AddressDao } from '../src/dao/address-dao';
import { InventoryDao } from '../src/dao/inventory-dao';
import { OrderDao } from '../src/dao/order-dao';
import { ProductDao, type CatalogItem } from '../src/dao/product-dao';
import { UserDao } from '../src/dao/user-dao';
import { openAppDatabase } from '../src/db/app-database';
import { transaction, type Db } from '../src/db/database';
import {
  ShippingService,
  TaxService,
  TotalsService,
} from '../src/modules/pricing/totals-service';
import { PasswordService } from '../src/security/password';
import { TAX_RATES } from '../src/modules/pricing/tax-rates';

export const DEMO_MARKER = 'demo_seed_v1';
export const DEMO_USERS = 200;
export const DEMO_ORDERS = 1000;
const DAY_MS = 86_400_000;
const RATINGS = [5, 4, 5, 3, 4, 5, 2, 4, 5, 1] as const;
const REVIEW_TITLES = [
  'Demo: disappointed shopper',
  'Demo: room for improvement',
  'Demo: mixed impressions',
  'Demo: happy with the purchase',
  'Demo: very satisfied shopper',
] as const;

// Fictional addresses for demonstrating provincial totals, never customer contact details.
const LOCATIONS = [
  { city: 'Toronto', province: 'ON', postalCode: 'M5V 2T6' },
  { city: 'Vancouver', province: 'BC', postalCode: 'V6B 1A1' },
  { city: 'Montreal', province: 'QC', postalCode: 'H2X 1Y4' },
  { city: 'Calgary', province: 'AB', postalCode: 'T2P 1J9' },
  { city: 'Winnipeg', province: 'MB', postalCode: 'R3C 0V8' },
  { city: 'Halifax', province: 'NS', postalCode: 'B3J 1S9' },
] as const;

interface CategoryPlan {
  category: CategorySlug;
  reviewProducts: CatalogItem[];
  purchaseProducts: CatalogItem[];
}

export interface DemoReport {
  status: 'created' | 'dry_run' | 'already_seeded';
  users: number;
  orders: number;
  reviews: number;
  from: string;
  to: string;
  categories: { category: CategorySlug; products: number; orders: number; reviews: number }[];
}

function timestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/** Uses a calendar year, clamping February 29 to February 28 in the preceding year. */
function windowStart(now: Date): Date {
  const start = new Date(now);
  start.setUTCDate(1);
  start.setUTCFullYear(now.getUTCFullYear() - 1);
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  start.setUTCDate(Math.min(now.getUTCDate(), lastDay.getUTCDate()));
  return start;
}

export function existingDemoReport(db: Db): DemoReport | undefined {
  const row = db.prepare('SELECT value FROM main.app_meta WHERE key = ?').get(DEMO_MARKER) as
    { value: string } | undefined;
  if (!row) return undefined;
  return { ...(JSON.parse(row.value) as DemoReport), status: 'already_seeded' };
}

function planCategories(products: ProductDao): CategoryPlan[] {
  return CATEGORY_SLUGS.map((category) => {
    const reviewProducts = products.list({ category }, 'popularity', 1, DEFAULT_PAGE_SIZE).items;
    // Prefer exactly the reviewed page; unpriced/out-of-stock reviews remain unverified.
    let purchaseProducts = reviewProducts.filter(
      (p) => p.priceCadCents !== null && p.priceCadCents > 0 && p.stockQuantity > 0,
    );
    if (purchaseProducts.length === 0) {
      purchaseProducts = products
        .list({ category, stock: ['in'] }, 'popularity', 1, DEFAULT_PAGE_SIZE)
        .items.filter((p) => p.priceCadCents !== null && p.priceCadCents > 0);
    }
    if (reviewProducts.length === 0 || purchaseProducts.length === 0) {
      throw new Error(
        `Cannot seed ${category}: need visible products and at least one priced, stocked product.`,
      );
    }
    return { category, reviewProducts, purchaseProducts };
  });
}

/** Inserts synthetic history atomically; uses existing schema, catalog and pricing logic only. */
export function seedDemo(
  db: Db,
  options: { now: Date; passwordHash?: string; dryRun?: boolean },
): DemoReport {
  if (!Number.isFinite(options.now.getTime())) throw new Error('Invalid seed date.');
  return transaction(db, () => {
    const existing = existingDemoReport(db);
    if (existing) return existing;

    const users = new UserDao(db);
    // Refuse collisions rather than taking ownership of an existing account.
    for (let i = 1; i <= DEMO_USERS; i += 1) {
      const tag = String(i).padStart(3, '0');
      if (
        users.findByUsername(`demo.customer${tag}`) ||
        users.findByEmail(`customer${tag}@demo.example.com`)
      ) {
        throw new Error(
          `Demo account ${tag} already exists without the seed marker; nothing was changed.`,
        );
      }
    }
    const products = new ProductDao(db);
    const plans = planCategories(products);
    const start = windowStart(options.now);
    const report: DemoReport = {
      status: options.dryRun ? 'dry_run' : 'created',
      users: DEMO_USERS,
      orders: DEMO_ORDERS,
      reviews: DEMO_ORDERS,
      from: timestamp(start),
      to: timestamp(options.now),
      categories: plans.map((p) => ({
        category: p.category,
        products: p.reviewProducts.length,
        orders: DEMO_ORDERS / plans.length,
        reviews: DEMO_ORDERS / plans.length,
      })),
    };
    if (options.dryRun) return report;
    if (!options.passwordHash?.startsWith('$argon2id$'))
      throw new Error('An Argon2id demo password hash is required.');

    const addresses = new AddressDao(db);
    const orders = new OrderDao(db);
    const inventory = new InventoryDao(db);
    const totalsService = new TotalsService(new ShippingService(), new TaxService());
    const setUserTime = db.prepare(
      'UPDATE main.users SET created_at = ?, updated_at = ? WHERE user_id = ?',
    );
    const setAddressTime = db.prepare(
      'UPDATE main.addresses SET created_at = ?, updated_at = ? WHERE user_id = ?',
    );
    const customers = Array.from({ length: DEMO_USERS }, (_, i) => {
      const tag = String(i + 1).padStart(3, '0');
      const fullName = `Demo${tag} Customer`;
      const id = users.insert({
        username: `demo.customer${tag}`,
        email: `customer${tag}@demo.example.com`,
        passwordHash: options.passwordHash!,
        firstName: `Demo${tag}`,
        lastName: 'Customer',
        phone: null,
        role: 'customer',
      });
      const shipping: OrderAddressDto = {
        fullName,
        line1: `${i + 1} Demo Street`,
        line2: null,
        ...LOCATIONS[i % LOCATIONS.length]!,
        country: 'CA',
        phone: null,
      };
      addresses.insert(id, 'shipping', shipping, true);
      addresses.insert(id, 'billing', shipping, true);
      setUserTime.run(report.from, report.from, id);
      setAddressTime.run(report.from, report.from, id);
      return { id, shipping };
    });

    const setOrderHistory = db.prepare(
      'UPDATE main.orders SET status = ?, placed_at = ?, updated_at = ? WHERE order_id = ?',
    );
    const setMovementTime = db.prepare(
      'UPDATE main.inventory_movements SET created_at = ? WHERE movement_id = ?',
    );
    const insertReview = db.prepare(`INSERT INTO main.reviews
      (product_id, user_id, rating, title, body, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);

    for (let n = 0; n < DEMO_ORDERS; n += 1) {
      const userIndex = n % DEMO_USERS;
      const round = Math.floor(n / DEMO_USERS);
      const customer = customers[userIndex]!;
      // Each person reviews five distinct categories; each category gets exactly 125 reviews.
      const plan = plans[(userIndex + round) % plans.length]!;
      const reviewIndex =
        Math.floor(userIndex / plans.length) + round * (DEMO_USERS / plans.length);
      const reviewed = plan.reviewProducts[reviewIndex % plan.reviewProducts.length]!;
      const purchased =
        reviewed.priceCadCents !== null && reviewed.priceCadCents > 0 && reviewed.stockQuantity > 0
          ? reviewed
          : plan.purchaseProducts[reviewIndex % plan.purchaseProducts.length]!;
      // Revalidate product references immediately before the writes, inside the same transaction.
      const product = products.findById(purchased.id);
      const reviewProduct = products.findById(reviewed.id);
      if (
        !product?.isActive ||
        product.priceCadCents === null ||
        product.priceCadCents <= 0 ||
        !product.priceBasis ||
        !reviewProduct?.isActive
      ) {
        throw new Error('A seed product is unavailable; nothing was changed.');
      }
      const placedMs =
        start.getTime() +
        Math.floor((options.now.getTime() - start.getTime()) * ((n + 0.5) / DEMO_ORDERS));
      const placedAt = timestamp(new Date(placedMs));
      const ageDays = (options.now.getTime() - placedMs) / DAY_MS;
      const status =
        ageDays < 3 ? 'paid' : ageDays < 7 ? 'processing' : ageDays < 14 ? 'shipped' : 'delivered';
      const totals = totalsService.totals({
        subtotalCents: product.priceCadCents,
        hasItems: true,
        province: customer.shipping.province,
        shippingMethod: n % 3 === 0 ? 'express' : 'regular',
      });
      const orderId = orders.nextId();
      const orderNumber = `BHA-${String(orderId).padStart(6, '0')}`;
      orders.insert({
        id: orderId,
        orderNumber,
        userId: customer.id,
        subtotalCents: totals.subtotal.cents,
        discountCents: totals.discount.cents,
        shippingMethod: totals.shippingMethod,
        shippingCents: totals.shipping.cents,
        taxCents: totals.tax.cents,
        totalCents: totals.total.cents,
        taxRatesVersion: totals.taxRatesVersion,
        shipping: customer.shipping,
        billing: customer.shipping,
        cardBrand: 'visa',
        cardLast4: '4242',
        paymentAttemptId: null,
      });
      orders.insertItem(orderId, {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        priceBasis: product.priceBasis,
        sourceUnitPriceEurCents:
          product.priceBasis === 'catalog_converted' ? product.sourcePriceEurCents : null,
        unitPriceCadCents: product.priceCadCents,
        quantity: 1,
        lineTotalCadCents: product.priceCadCents,
      });
      for (const line of totals.taxLines) {
        orders.insertTaxLine(orderId, {
          code: line.code,
          label: line.label,
          ratePpm: TAX_RATES[customer.shipping.province].find((rate) => rate.code === line.code)!
            .ratePpm,
          taxableBaseCents: line.taxableBase.cents,
          amountCents: line.amount.cents,
        });
      }
      setOrderHistory.run(status, placedAt, placedAt, orderId);

      // Synthetic historical replenishment offsets the sale so current demo stock stays usable.
      for (const delta of [1, -1]) {
        const after = inventory.adjust(product.id, delta);
        if (after === null)
          throw new Error('Missing inventory for a seed product; nothing was changed.');
        const movementId = inventory.insertMovement({
          productId: product.id,
          delta,
          quantityAfter: after,
          reason: delta > 0 ? 'correction' : 'sale',
          orderId,
          actorUserId: customer.id,
          note:
            delta > 0
              ? 'DEMO seed: synthetic historical replenishment.'
              : 'DEMO seed: synthetic historical purchase.',
        });
        setMovementTime.run(placedAt, movementId);
      }
      const rating = RATINGS[n % RATINGS.length]!;
      const review = createReviewSchema.parse({
        rating,
        title: REVIEW_TITLES[rating - 1],
        body:
          `[DEMO DATA] Fictional ${rating}-star review for ${reviewProduct.name}. ` +
          'Created for the course demonstration to show review summaries and purchase labels. ' +
          'This is synthetic feedback, not a real product assessment.',
      });
      const reviewedAt = timestamp(
        new Date(placedMs + Math.floor((options.now.getTime() - placedMs) * 0.05)),
      );
      insertReview.run(
        reviewed.id,
        customer.id,
        review.rating,
        review.title,
        review.body,
        reviewedAt,
        reviewedAt,
      );
    }
    db.prepare('INSERT INTO main.app_meta (key, value) VALUES (?, ?)').run(
      DEMO_MARKER,
      JSON.stringify(report),
    );
    return report;
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    process.stdout.write(
      'Usage: npm run seed:demo -- [--dry-run]\nSet DEMO_PASSWORD (12+ characters) in backend/.env or the shell.\n',
    );
    return;
  }
  if (args.some((arg) => arg !== '--dry-run')) throw new Error('Unknown option. Use --help.');
  if (process.env.NODE_ENV === 'production')
    throw new Error('seed:demo is for local demonstrations only.');
  const paths = databasePathsFromEnv();
  if (!existsSync(paths.appDbPath)) {
    throw new Error('The application database does not exist. Run "npm run db:setup" first.');
  }
  const appPath = realpathSync(paths.appDbPath);
  const catalogDirectory = path.dirname(realpathSync(paths.catalogDbPath));
  const relative = path.relative(catalogDirectory, appPath);
  if (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
  ) {
    throw new Error('The demo database must be outside the read-only catalog directory.');
  }
  process.stdout.write(`Demo database: ${paths.appDbPath}\n`);
  const db = openAppDatabase(paths.appDbPath, paths.catalogDbPath);
  try {
    const existing = existingDemoReport(db);
    const dryRun = args.includes('--dry-run');
    if (!existing && !dryRun && !process.env.DEMO_PASSWORD) {
      throw new Error(
        'Set DEMO_PASSWORD (12+ characters) in backend/.env or the shell before seeding.',
      );
    }
    // One shared hash is intentional for these clearly marked, disposable demo accounts.
    const passwordHash =
      !existing && !dryRun
        ? await new PasswordService().hash(passwordSchema.parse(process.env.DEMO_PASSWORD))
        : undefined;
    const report = seedDemo(db, {
      now: new Date(),
      ...(passwordHash ? { passwordHash } : {}),
      dryRun,
    });
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (report.status === 'already_seeded')
      process.stdout.write('Already seeded; nothing changed.\n');
    else if (!dryRun)
      process.stdout.write(
        'Demo login: demo.customer001 through demo.customer200, using DEMO_PASSWORD.\n',
      );
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(
      `seed:demo failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
