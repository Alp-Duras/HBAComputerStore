#!/bin/sh
# First-start setup for the container (ADR-037). Creates app.db only when it is missing, then runs
# the two seeders, which are safe to rerun, and starts the server as PID 1.
set -e
cd /app

db_path="backend/${APP_DB_PATH#./}"
if [ ! -f "$db_path" ]; then
  echo "No application database yet: creating and seeding it."
  npm run db:setup
fi

npm run seed:admin
npm run seed:demo

# Same command as `npm start -w backend`, without npm in between, so `docker stop` (SIGTERM)
# reaches the server's own shutdown handler, which closes the database cleanly.
cd backend
exec ../node_modules/.bin/tsx src/server.ts
