# ── Build stage ──
FROM node:20-alpine AS builder

RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/shared-types/ packages/shared-types/
COPY apps/admin-web/package.json apps/admin-web/

RUN pnpm install --frozen-lockfile

COPY apps/admin-web/ apps/admin-web/

RUN pnpm --filter @delivary/admin-web run build

# ── Serve stage ──
FROM nginx:alpine AS runner

COPY --from=builder /app/apps/admin-web/dist/ /usr/share/nginx/html/
COPY apps/admin-web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
