# ==============================================================================
# Multi-stage Production Dockerfile — Backend (NestJS + Prisma + PostgreSQL)
# Stage 1 (builder): Install all deps, generate Prisma Client, compile TypeScript
# Stage 2 (runner):  Lean Alpine runtime, prod deps only, non-root user + healthcheck
# ==============================================================================
FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293 AS builder

WORKDIR /app

RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci --no-audit --no-fund
RUN npx prisma generate

COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293 AS runner

WORKDIR /app

RUN apk add --no-cache openssl wget \
  && addgroup -S nestjs \
  && adduser -S nestjs -G nestjs

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder --chown=nestjs:nestjs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nestjs /app/dist ./dist
COPY --from=builder --chown=nestjs:nestjs /app/prisma ./prisma
COPY --from=builder --chown=nestjs:nestjs /app/package.json ./package.json

USER nestjs

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health/live || exit 1

CMD ["node", "dist/src/main.js"]
