// Creates backend/web-app-database/app.db. Usage: npm run db:setup [-- --reset]
import { databasePathsFromEnv } from '../src/config/config';
import { setupAppDatabase } from '../src/db/setup';

const reset = process.argv.includes('--reset');
const { appDbPath, catalogDbPath } = databasePathsFromEnv();

try {
  const started = Date.now();
  const report = setupAppDatabase({ appDbPath, catalogDbPath, reset, log: (l) => console.log(l) });
  console.log(`app.db ready at ${appDbPath} in ${Date.now() - started} ms`);
  console.log(
    `  catalog (read-only): ${report.catalogProducts} products, sha256 ${report.catalogSha256}`,
  );
  console.log(`  inventory rows: ${report.inventoryRows}`);
  console.log(`  fixed CAD prices (1 EUR = 1.5785 CAD, 2026-10-21): ${report.pricedRows}`);
  for (const [name, rows] of Object.entries(report.derived)) console.log(`  ${name}: ${rows}`);
} catch (error) {
  console.error(`db:setup failed: ${(error as Error).message}`);
  process.exitCode = 1;
}
