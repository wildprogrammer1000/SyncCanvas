FROM node:22.23.5-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
RUN npm install -g pnpm@11.15.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile
COPY apps/api/ apps/api/
COPY apps/web/ apps/web/
ENV STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 SITE_URL=https://synccanvas.seungjuh.com NEXT_PUBLIC_API_URL=/api NEXT_PUBLIC_WS_URL=wss://synccanvas.seungjuh.com/ws
ARG GOOGLE_SITE_VERIFICATION
ARG NAVER_SITE_VERIFICATION
RUN pnpm db:generate && pnpm build
# Keep the API dependency tree separate from the traced Next.js runtime.
WORKDIR /runtime
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/api/prisma apps/api/prisma
RUN pnpm --filter api install --frozen-lockfile && pnpm db:generate

FROM base
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /runtime/ /api/
COPY --from=build /app/apps/api/dist /api/apps/api/dist
COPY --from=build --chown=node:node /app/apps/web/.next/standalone/ ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
RUN mkdir -p /api/apps/api/.board-assets && chown node:node /api/apps/api/.board-assets
COPY deploy/nginx.conf /etc/synccanvas/nginx.conf
USER node
CMD ["node","apps/web/server.js"]
