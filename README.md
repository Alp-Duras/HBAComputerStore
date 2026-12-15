# BHA Computer Parts


A full-stack online store for PC components, aimed at Canadian shoppers: CPUs, coolers, motherboards, memory, storage, video cards, power supplies and cases. Built as a team project for the EECS e-store specification.

## Team

| Member | Responsibilities |
|---|---|
| Alp | All database work (sourcing the dataset, building the catalog database, application database , Docker packaging)|
| Benson | Focused on the backend |
| Harit | Focused on the frontend |

## For the Grader (TA/Prof)

- **Repository:** https://github.com/Alp-Duras/HBAComputerStore
- **Demonstration:** completed on Friday, December 11.
- **Project Report:** Available in here, the github repo

**1. Download the source code**, either way:

- With Git:

  ```bash
  git clone https://github.com/Alp-Duras/HBAComputerStore.git
  cd HBAComputerStore
  ```

- Or as a ZIP: on the repository page, click **Code → Download ZIP**, then unzip it and open the `HBAComputerStore` folder.

**2. Start the store with one command.** With Docker Desktop running, open a terminal in the project root folder (the folder that contains `docker-compose.yml`) and run:

```bash
docker compose up --build
```

When the server has started, open http://localhost:4000. The first build takes a few minutes; the database, the administrator account and the demo data are all created automatically.

**3. Sign in** with the default accounts:

| Account | Username | Password |
|---|---|---|
| Administrator | `store.admin` | `123456789admin!` |
| Demo customers | `demo.customer001` … `demo.customer200` | `CourseDemoOnly-2026!` |

The administrator opens **Store admin** from the account menu (or goes to `/admin`).

If you run into any issues, see [How to run](#how-to-run) below for the detailed Docker and npm instructions, the login details and the commands to stop or reset the store.

## Technologies

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, React Hook Form, zod, CSS Modules |
| Backend | Node.js (22.22+), Express 5, TypeScript (run with `tsx`), zod, argon2 (password hashing), helmet, express-rate-limit, pino (logging), PDFKit (sales report PDFs) |
| Database | SQLite through Node's built-in `node:sqlite`: a read-only catalog database and a separate application database, with SQL migrations and FTS5 full-text search |
| Deployment | Docker (`node:24-bookworm-slim` image) and Docker Compose; one container serves the API and the built frontend on port 4000 |

## Project structure

```
.
├── backend/                     Express API (port 4000, routes under /api)
│   ├── product-database/        pcparts.db, the read-only product catalog (committed)
│   ├── web-app-database/        app.db, the application database (created by db:setup, gitignored)
│   ├── scripts/                 db-setup.ts, seed-admin.ts, seed-demo.ts
│   ├── src/
│   │   ├── config/              Environment settings
│   │   ├── dao/                 Data access objects (one per area: products, orders, users...)
│   │   ├── db/                  Connections, setup, migration runner
│   │   │   └── migrations/      001_meta.sql ... 012_order_admin.sql
│   │   ├── middleware/          Sessions, CSRF/request guards, rate limits, validation, errors
│   │   ├── modules/             Routes, controllers and services per feature
│   │   │                        (catalog, search, compare, cart, ordering, pricing,
│   │   │                         reviews, identity, account, admin, engagement, health)
│   │   ├── security/            Password hashing and tokens
│   │   └── server.ts            Entry point
│   └── .env.example             Template for backend/.env
├── frontend/                    React app (port 5173 in development)
│   └── src/
│       ├── api/                 API client per area
│       ├── components/          Shared UI components
│       ├── features/            Feature modules (catalog, cart, checkout, admin...)
│       ├── routes/              Pages (storefront, account, admin)
│       ├── lib/  styles/        Helpers, design tokens and base styles
│       └── router.tsx  main.tsx
├── shared/                      Types and zod schemas used by both frontend and backend
├── docker/entrypoint.sh         First-start setup inside the container
├── Dockerfile
├── docker-compose.yml
├── docs/                        Design documents (API reference, database design, architecture)
└── package.json                 npm workspaces: shared, backend, frontend
```

## How to run

There are two ways to run the store. Docker is the quickest; npm is for development.

### Option 1: Docker (one command)

**Dependencies:** Docker Desktop (or Docker Engine with the Compose plugin). Node.js is not needed.

From the project root:

```bash
docker compose up --build
```

This one command:

1. Builds the image and installs every npm dependency inside it
2. Builds the frontend
3. On the first start, creates the application database (`db:setup`)
4. Seeds the administrator account (`seed:admin`)
5. Seeds 200 demo customers with orders and reviews (`seed:demo`)
6. Starts the server

Then open http://localhost:4000 and sign in with:

| Account | Username | Password |
|---|---|---|
| Administrator | `store.admin` | `123456789admin!` |
| Demo customers | `demo.customer001` … `demo.customer200` | `CourseDemoOnly-2026!` |

These are **demo-only** defaults set in the `Dockerfile` (the same values as `backend/.env.example`). To use your own, create a `.env` file in the project root, next to `docker-compose.yml`, **before the first start**, for example:

```
ADMIN_USERNAME=my.admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-12-or-more-characters
DEMO_PASSWORD=choose-12-or-more-characters
```

Every line of that file is passed to the container, so any backend setting (such as `PAYMENT_DENY_EVERY_N` or `LOW_STOCK_THRESHOLD`) can be changed there. Docker does **not** read `backend/.env`. Accounts are only created on the first start, so changing a password later needs `docker compose down -v` (which deletes the data).

| Command | Purpose |
|---|---|
| `docker compose up --build` | Build and start in the foreground |
| `docker compose up --build -d` | Build and start in the background |
| `docker compose logs -f` | Follow the server output |
| `docker compose down` | Stop; accounts and orders are kept in the `appdata` volume |
| `docker compose down -v` | Stop and delete the data; the next start creates and seeds a fresh store |

Use port 4000. To map a different host port, also set `APP_ORIGIN` to the address you open (for example `http://localhost:8080`), otherwise sign-in and checkout are refused with `CSRF_REJECTED`.

The image can also run without Compose:

```bash
docker run -d -p 4000:4000 -v bha-appdata:/app/backend/web-app-database bha-computer-parts:local
```

### Option 2: npm (development)

**Dependencies:** Node.js 22.22 or newer (the backend uses the built-in `node:sqlite`) and npm. All other packages are installed by `npm install`.

1. Install dependencies for all three workspaces:

   ```bash
   npm install
   ```

2. Copy `backend/.env.example` to `backend/.env`. Set `ADMIN_USERNAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters), and `DEMO_PASSWORD` if you want demo data. Relative paths in `backend/.env` resolve against `backend/`.

3. Create the application database:

   ```bash
   npm run db:setup
   ```

4. Create the administrator:

   ```bash
   npm run seed:admin
   ```

5. Optional: add demo customers, orders and reviews:

   ```bash
   npm run seed:demo
   ```

6. Start the backend and frontend together:

   ```bash
   npm run dev
   ```

Open http://localhost:5173. The administrator opens **Store admin** from the account menu (or `/admin`).

### npm scripts

Run these from the project root.

| Command | Flags | Purpose |
|---|---|---|
| `npm install` | | Install dependencies for `shared`, `backend` and `frontend` |
| `npm run dev` | | Start the backend (port 4000, with file watching) and frontend (port 5173) together |
| `npm run db:setup` | | Create `backend/web-app-database/app.db` and apply all migrations. Refuses to run if `app.db` already exists |
| | `-- --reset` | Delete and recreate `app.db`. **All accounts, orders and reviews are lost**; the catalog is untouched |
| `npm run seed:admin` | | Create the first administrator from `ADMIN_*` in `backend/.env`. Safe to rerun; there is no admin self-registration |
| `npm run seed:demo` | | Add 200 demo customers, 1,000 orders and 1,000 reviews. Needs `DEMO_PASSWORD` |
| | `-- --dry-run` | Preview what would be created without writing anything |
| `npm run typecheck` | | Type-check every workspace |
| `npm run start -w backend` | | Start the backend without file watching |
| `npm run build -w frontend` | | Production build of the frontend into `frontend/dist` |
| `npm run preview -w frontend` | | Serve the built frontend and proxy `/api` to port 4000 |

The `--` before a flag passes it through npm to the script, for example `npm run db:setup -- --reset`.
# BHA Computer Parts: extra features added after the main release

These features were added after the initial realease, as innovoational extra features

| # | Feature | Area | What it does |
|---|---|---|---|
| 1 | Grid view by default | Customer | Product listings open in grid view; a saved list/grid choice still wins |
| 2 | In stock / Out of stock filters | Customer | Stock filter with live counts at the top of the filter panel |
| 3 | Side-by-side comparison | Customer | Compare 2–4 parts of one category; tray, "differences only", best-value marks |
| 4 | Reviews and star ratings | Customer + Admin | One review per product per user, "Verified purchase" label, admin can hide reviews |
| 5 | Sales report PDF | Admin | Download sales by month/year, filtered by category and brand |
| 6 | Cancel a paid order (refund) | Admin | Cancel with a reason; stock returned, simulated refund recorded, audit log; customer sees "Cancelled" |
| 7 | Edit an order's addresses | Admin | Edit shipping/billing of a paid order; province locked, amounts never recomputed |
| 8 | "Most popular" default sort | Customer | Category listings sort by popularity by default; searches keep Best match |
| 9 | Order invoice PDF | Customer + Admin | "Download invoice (PDF)" on customer and admin order pages |
|10 | Accept or Decline Cookies Feature | Customer | Frontend in React; displays once, then disappears, display cookies. 
|11 | Frequently Asked Questions | Customer | Frontend in React; The Frequently Asked Questions Page
## Database structure

The store uses two SQLite files, kept separate so the catalog stays exactly as imported.

### `backend/product-database/pcparts.db` (catalog, read-only, committed)

| Table / view | Contents |
|---|---|
| `categories` | The 8 categories (slug and display name) |
| `brands` | 343 brands |
| `products` | One row per product: SKU, name, category, brand, EUR price in cents, initial stock, rating count, image and source URLs |
| `product_specs` | Specs per product (for example `Core Count`), with the original text, a parsed number and a unit |
| `v_product_catalog` | View joining products with their category and brand |

### `backend/web-app-database/app.db` (application data, gitignored)

Created by `db:setup`:

| Table | Contents |
|---|---|
| `users` | Customer and administrator accounts (argon2 password hashes) |
| `sessions` | Signed-in sessions |
| `addresses` | Saved shipping addresses |
| `payment_methods` | Saved cards: brand, last 4, expiry and holder name only, never a card number or CVV |
| `inventory` | Live stock for every product |
| `inventory_movements` | Log of every stock change (sales, restocks, cancellations) |
| `store_brands` | Brands added by an admin |
| `store_products` | Products added by an admin |
| `store_product_specs` | Specs for admin-added products |
| `pricing_snapshot` | The one fixed EUR to CAD conversion |
| `catalog_prices` | CAD price for each catalog product |
| `product_overlays` | Admin changes to catalog products (for example a store price) |
| `price_history` | History of price changes |
| `products_fts` | Full-text search index |
| `product_facets` | Filter values parsed from specs |
| `carts` | Carts for guests and signed-in customers |
| `cart_items` | Products in each cart |
| `payment_attempts` | Every simulated payment, approved or declined |
| `orders` | Placed orders with CAD totals |
| `order_items` | Products in each order |
| `order_tax_lines` | Itemized taxes per order |
| `reviews` | Customer reviews and star ratings |
| `audit_log` | Administrator actions |
| `app_meta` | Setup metadata (catalog hash, setup date) |
| `schema_migrations` | Internal record of applied schema versions |

## Database setup

`npm run db:setup` (run automatically by Docker on the first start):

1. Checks the catalog file and records its SHA-256 hash
2. Creates `app.db` and all of its tables
3. Copies each product's initial stock into `inventory`
4. Converts every EUR price once into a fixed CAD snapshot (1 EUR = 1.5785 CAD, rate of 2026-10-21)
5. Builds the search index and filter facets
6. Runs an integrity check and confirms the catalog file did not change

After that, prices are never converted again at runtime, and live stock is read only from `app.db`.

To start over, stop the servers and run `npm run db:setup -- --reset`, then `npm run seed:admin` again. With Docker, use `docker compose down -v` and start again.

## Demo data

`npm run seed:demo` fills the store so the admin reports and reviews have something to show:

- 200 customers, `demo.customer001` … `demo.customer200` (emails `customer001@demo.example.com` …), all with the password in `DEMO_PASSWORD`
- 5 orders and 5 reviews per customer (1,000 of each), spread over the last twelve months
- Fictional addresses in six provinces, so taxes differ by province

To set it up without Docker:

1. Stop the servers
2. Set `DEMO_PASSWORD` (12+ characters) in `backend/.env` or the shell
3. Run `npm run seed:demo` (or `npm run seed:demo -- --dry-run` to preview)

It is safe to rerun (a second run reports `already_seeded`), keeps existing data, rolls back everything if it fails, refuses to run with `NODE_ENV=production`, and never changes the catalog or current stock levels. Docker runs it automatically on every start; after the first, it does nothing.
## Where the data comes from

The product catalog comes from a public PC-parts dataset on Hugging Face. It was cleaned and converted into a SQLite database, `backend/product-database/pcparts.db`, which ships with the repository:

- 47,878 products across 8 categories, 343 brands and 235,132 spec rows
- Prices in EUR (source data), with images and source links

| Category | Products |
|---|---|
| Memory | 14,085 |
| Case | 7,028 |
| Video Card | 6,754 |
| Storage | 6,647 |
| Motherboard | 5,193 |
| Power Supply | 3,659 |
| CPU Cooler | 3,075 |
| CPU | 1,437 |

The app opens this file **read-only** and never changes it. Product images load from the internet.

## Payments, prices and taxes

- Payments are **simulated**. Card number, expiry and CVV are checked in the browser only and never sent to the backend; only brand, last 4, expiry and holder name are stored. Expired cards and the test card `4000 0000 0000 0002` are declined, and every 3rd payment is declined (`PAYMENT_DENY_EVERY_N`, `0` turns it off) with "Credit Card Authorization Failed." Use test numbers such as `4242 4242 4242 4242`; never enter a real card.
- All prices are in CAD: the fixed snapshot of the dataset's EUR prices, or a price set by an admin.
- Taxes (GST/HST/PST/QST by province) and shipping ($4.99 regular or $9.99 express under $100, free from $100) are computed by the backend.
- As well as all the products here are real, however prices can a bit from real world suppliers. We make sure they are suited in their best form to mirror real world pricing of products.
HBAComputerPartsWeb © Copyright
