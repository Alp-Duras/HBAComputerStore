import { ConfigError, loadConfig } from './config/config';
import { openAppDatabase } from './db/app-database';
import { createApp } from './app';
import { createLogger } from './logging/logger';

function main(): void {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
  const logger = createLogger({ level: config.logLevel, pretty: config.nodeEnv === 'development' });

  let db;
  try {
    db = openAppDatabase(config.appDbPath, config.catalogDbPath);
  } catch (error) {
    logger.fatal((error as Error).message);
    process.exit(1);
  }

  const app = createApp({ config, db, logger });
  const server = app.listen(config.port, config.host, () => {
    logger.info(`Store API listening on http://${config.host}:${config.port}/api`);
    if (config.staticDir) logger.info(`Serving the built frontend from ${config.staticDir}`);
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
