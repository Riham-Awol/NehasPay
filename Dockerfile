# PaySure — production image (Next.js server + Prisma + Tesseract/Poppler for receipt OCR)

FROM node:22-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
# Public values are inlined into the browser bundle, so they are needed at build time.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG NEXT_PUBLIC_APP_NAME=PaySure
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME
# The env schema is validated when route modules load during the build. These
# placeholders only satisfy that check; real values are read at runtime.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    AUTH_SECRET="build-time-placeholder-not-used-at-runtime-000" \
    npm run build

FROM base AS run
RUN apt-get update \
  && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng poppler-utils \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
# Prisma CLI (migrations) is a dev dependency and the seed imports lib/, so the
# whole build tree is kept.
COPY --from=build --chown=node:node /app ./
RUN mkdir -p .storage && chown node:node .storage
USER node
EXPOSE 3000
# Apply migrations and (idempotent) permission/role seed, then serve.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node prisma/seed.mjs && node_modules/.bin/next start -p ${PORT:-3000}"]
