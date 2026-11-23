import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Config } from './config/config';
import type { Db } from './db/database';
import { HealthDao } from './dao/health-dao';
import type { Logger } from './logging/logger';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler';
import { originCheck, requireJsonBody } from './middleware/request-guards';
import { requestId } from './middleware/request-id';
import { HealthService } from './modules/health/health-service';
import { healthRouter } from './modules/health/routes';
import { ProductDao } from './dao/product-dao';
import { TaxonomyDao } from './dao/taxonomy-dao';
import { CatalogService } from './modules/catalog/catalog-service';
import { CatalogController } from './modules/catalog/controller';
import { ProductMapper } from './modules/catalog/product-mapper';
import { catalogRouter } from './modules/catalog/routes';
import { PricingService } from './modules/pricing/pricing-service';
import { FacetDao } from './dao/facet-dao';
import { SearchDao } from './dao/search-dao';
import { createRateLimit } from './middleware/rate-limit';
import { SearchController } from './modules/search/controller';
import { FacetService } from './modules/search/facet-service';
import { searchRouter } from './modules/search/routes';
import { CompareController } from './modules/compare/controller';
import { BestSellerDao } from './dao/best-seller-dao';
import { BestSellerService } from './modules/engagement/best-seller-service';
import { EngagementController } from './modules/engagement/controller';
import { engagementRouter } from './modules/engagement/routes';
import { ReviewDao } from './dao/review-dao';
import { ReviewController } from './modules/reviews/controller';
import { ReviewService, reviewStatsFrom } from './modules/reviews/review-service';
import { reviewRouter } from './modules/reviews/routes';
import { SalesReportDao } from './dao/sales-report-dao';
import { SalesReportService } from './modules/admin/sales-report-service';
import { AdminOrderService } from './modules/admin/admin-order-service';
import { CompareService } from './modules/compare/compare-service';
import { compareRouter } from './modules/compare/routes';
import { SearchService } from './modules/search/search-service';
import { CartDao } from './dao/cart-dao';
import { CartController } from './modules/cart/controller';
import { cartRouter } from './modules/cart/routes';
import { CartService } from './modules/cart/cart-service';
import { ShippingService, TaxService, TotalsService } from './modules/pricing/totals-service';
import { AddressDao } from './dao/address-dao';
import { PaymentMethodDao } from './dao/payment-method-dao';
import { SessionDao } from './dao/session-dao';
import { UserDao } from './dao/user-dao';
import { ipKey } from './middleware/rate-limit';
import { sessionMiddleware } from './middleware/session';
import { AccountService } from './modules/account/account-service';
import { AccountController } from './modules/account/controller';
import { accountRouter } from './modules/account/routes';
import { IdentityController } from './modules/identity/controller';
import { IdentityService } from './modules/identity/identity-service';
import { identityRouter } from './modules/identity/routes';
import { SessionService } from './modules/identity/session-service';
import { PasswordService } from './security/password';
import { InventoryDao } from './dao/inventory-dao';
import { OrderDao } from './dao/order-dao';
import { CheckoutFacade } from './modules/ordering/checkout-facade';
import { OrderingController } from './modules/ordering/controller';
import { OrderService } from './modules/ordering/order-service';
import { QuoteService } from './modules/ordering/quote-service';
import { SimulatedPayment } from './modules/ordering/simulated-payment';
import { orderingRouter } from './modules/ordering/routes';
import { AdminQueryDao } from './dao/admin-query-dao';
import { AuditDao } from './dao/audit-dao';
import { StoreProductDao } from './dao/store-product-dao';
import { AdminCustomerService } from './modules/admin/admin-customer-service';
import { AdminInventoryService } from './modules/admin/admin-inventory-service';
import { AdminProductService } from './modules/admin/admin-product-service';
import { AdminSalesService } from './modules/admin/admin-sales-service';
import { AdminController } from './modules/admin/controller';
import { adminRouter } from './modules/admin/routes';

export interface AppDeps {
  config: Config;
  db: Db;
  logger: Logger;
  /** Rate limits are on by default; tests that are not about them switch them off. */
  rateLimits?: boolean;
}

/** Hosts the catalog serves product images from (DQ-04); used by the CSP img-src. */
export const IMAGE_HOSTS = [
  'https://cdna.pcpartpicker.com',
  'https://fr.pcpartpicker.com',
  'https://*.ssl-images-amazon.com',
  'https://m.media-amazon.com',
];

/**
 * Serves the built React app on the same origin as `/api` (ADR-037). Files that exist are sent
 * as is; any other GET outside `/api` gets index.html so client-side routes such as
 * /products/123 load. Unknown `/api` paths fall through to the JSON NOT_FOUND.
 */
function frontendRouter(staticDir: string): express.Router {
  const router = express.Router();
  router.use(express.static(staticDir, { index: false }));
  router.use((req, res, next) => {
    const isApi = req.path === '/api' || req.path.startsWith('/api/');
    if ((req.method !== 'GET' && req.method !== 'HEAD') || isApi) return next();
    res.sendFile(path.join(staticDir, 'index.html'));
  });
  return router;
}

/** The composition root: builds DAOs and services and mounts the routers (ADR-002). */
export function createApp(deps: AppDeps): Express {
  const { config, db, logger } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      // Bodies are never logged; only method, URL, status and timing.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      autoLogging: config.nodeEnv !== 'test',
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:', ...IMAGE_HOSTS] },
      },
    }),
  );
  app.use(requireJsonBody);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const cookies = { secure: config.nodeEnv === 'production', ttlDays: config.sessionTtlDays };
  const limitsOn = deps.rateLimits !== false;
  const sessions = new SessionService(new SessionDao(db), config.sessionTtlDays);
  app.use(sessionMiddleware(sessions, cookies));
  app.use(originCheck(config.appOrigin, logger));

  const healthService = new HealthService(new HealthDao(db));

  const pricing = new PricingService();
  const mapper = new ProductMapper(pricing, config.lowStockThreshold);
  const productDao = new ProductDao(db);
  const reviewDao = new ReviewDao(db);
  const catalogService = new CatalogService(
    productDao,
    new TaxonomyDao(db),
    pricing,
    mapper,
    (ids) => reviewStatsFrom(reviewDao, ids),
  );

  const api = express.Router();
  api.use(healthRouter(healthService));
  const searchService = new SearchService(new SearchDao(db), productDao, catalogService);
  const facetService = new FacetService(new FacetDao(db));
  api.use(
    engagementRouter(
      new EngagementController(new BestSellerService(new BestSellerDao(db), catalogService)),
    ),
  );
  api.use(
    catalogRouter(
      new CatalogController(catalogService, {
        toMatch: (q) => searchService.toMatch(q),
        facetCounter: (query, filter) => facetService.facetsFor(query, filter),
      }),
    ),
  );
  api.use(compareRouter(new CompareController(new CompareService(productDao, catalogService))));
  const totals = new TotalsService(new ShippingService(), new TaxService());
  const cartService = new CartService(db, new CartDao(db), catalogService, pricing, totals);
  api.use(cartRouter(new CartController(cartService, config.nodeEnv === 'production')));

  const users = new UserDao(db);
  const addresses = new AddressDao(db);
  const cards = new PaymentMethodDao(db);
  const passwords = new PasswordService();
  const identityService = new IdentityService(
    db,
    users,
    addresses,
    cards,
    passwords,
    sessions,
    cartService,
    logger,
  );
  api.use(
    identityRouter(new IdentityController(identityService, cookies), {
      // API.md §7: login 10 per 15 min per IP + identifier; register 5 per hour per IP.
      login: createRateLimit({
        name: 'login',
        windowMs: 15 * 60_000,
        limit: 10,
        logger,
        enabled: limitsOn,
        key: (req) => {
          const id: unknown = (req.body as { identifier?: unknown } | undefined)?.identifier;
          return `${ipKey(req)}|${typeof id === 'string' ? id.trim().toLowerCase() : ''}`;
        },
      }),
      register: createRateLimit({
        name: 'register',
        windowMs: 60 * 60_000,
        limit: 5,
        logger,
        enabled: limitsOn,
      }),
    }),
  );
  const accountService = new AccountService(db, users, addresses, cards, passwords, sessions);
  api.use(accountRouter(new AccountController(accountService, cookies)));

  const orderDao = new OrderDao(db);
  const inventoryDao = new InventoryDao(db);
  const orderService = new OrderService(orderDao);
  const quoteService = new QuoteService(cartService);
  const checkout = new CheckoutFacade(
    db,
    quoteService,
    cartService,
    addresses,
    cards,
    orderDao,
    orderService,
    inventoryDao,
    new SimulatedPayment(config.paymentDenyEveryN),
    logger,
  );
  api.use(
    orderingRouter(
      new OrderingController(quoteService, checkout, orderService),
      // API.md §7: checkout 10 per 10 minutes per user.
      createRateLimit({
        name: 'checkout',
        windowMs: 10 * 60_000,
        limit: 10,
        logger,
        enabled: limitsOn,
        key: (req) => `user:${req.user?.id ?? ipKey(req)}`,
      }),
    ),
  );
  api.use(
    searchRouter(
      new SearchController(searchService, facetService),
      createRateLimit({ name: 'suggest', windowMs: 60_000, limit: 60, logger, enabled: limitsOn }),
    ),
  );

  const adminQueries = new AdminQueryDao(db);
  const audit = new AuditDao(db);
  const reviewService = new ReviewService(db, reviewDao, catalogService, audit);
  const adminSales = new AdminSalesService(adminQueries, orderDao, orderService, users);
  api.use(
    reviewRouter(
      new ReviewController(reviewService),
      // API.md §7: review writes 20 per hour per user.
      createRateLimit({
        name: 'review',
        windowMs: 60 * 60_000,
        limit: 20,
        logger,
        enabled: limitsOn,
        key: (req) => `user:${req.user?.id ?? ipKey(req)}`,
      }),
    ),
  );
  api.use(
    '/admin',
    adminRouter(
      new AdminController(
        adminSales,
        new AdminCustomerService(
          db,
          adminQueries,
          users,
          accountService,
          sessions,
          orderService,
          audit,
        ),
        new AdminInventoryService(
          db,
          adminQueries,
          inventoryDao,
          catalogService,
          audit,
          config.lowStockThreshold,
          logger,
        ),
        new AdminProductService(
          db,
          productDao,
          new StoreProductDao(db),
          new SearchDao(db),
          catalogService,
          pricing,
          audit,
        ),
        reviewService,
        new SalesReportService(new SalesReportDao(db)),
        new AdminOrderService(db, orderDao, inventoryDao, audit, adminSales, logger),
      ),
      logger,
      // API.md §7: admin 300 per 5 minutes per user.
      createRateLimit({
        name: 'admin',
        windowMs: 5 * 60_000,
        limit: 300,
        logger,
        enabled: limitsOn,
        key: (req) => `user:${req.user?.id ?? ipKey(req)}`,
      }),
    ),
  );
  app.use('/api', api);
  if (config.staticDir) app.use(frontendRouter(config.staticDir));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
