# BHA Computer Parts: one image with the API, the built frontend and the read-only catalog (ADR-037).
# Debian slim (glibc) so argon2's prebuilt binary loads; node:sqlite needs Node 22.22 or newer.
FROM node:24-bookworm-slim

WORKDIR /app

# Install dependencies first so this layer is reused when only source files change.
# All dependencies are installed: the backend runs through tsx, a dev dependency (KI-20).
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --no-audit --no-fund

COPY shared shared
COPY backend backend
COPY frontend frontend
RUN npm run build -w frontend

COPY docker/entrypoint.sh /usr/local/bin/bha-entrypoint
RUN chmod +x /usr/local/bin/bha-entrypoint \
 && mkdir -p backend/web-app-database \
 && chown -R node:node backend/web-app-database

# Defaults so the image runs on its own (`docker run -p 4000:4000 ...`); a .env next to
# docker-compose.yml or `docker run -e` overrides any of them.
# NODE_ENV stays development because seed:demo refuses production (plain-HTTP cookies are fine on localhost).
ENV NODE_ENV=development \
    HOST=0.0.0.0 \
    PORT=4000 \
    APP_ORIGIN=http://localhost:4000 \
    STATIC_DIR=../frontend/dist \
    APP_DB_PATH=./web-app-database/app.db \
    CATALOG_DB_PATH=./product-database/pcparts.db \
    PAYMENT_DENY_EVERY_N=3

# DEMO-ONLY accounts, the same values as backend/.env.example. They are public in this image;
# never reuse them for anything real. Override them before the first start to choose your own.
ENV ADMIN_USERNAME=store.admin \
    ADMIN_EMAIL=admin@hba.com \
    ADMIN_PASSWORD=123456789admin! \
    DEMO_PASSWORD=CourseDemoOnly-2026!

USER node
EXPOSE 4000
VOLUME ["/app/backend/web-app-database"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["bha-entrypoint"]
