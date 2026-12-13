# Krepton AI: one Dockerfile, one target per runtime.
#   setup  : pushes the schema, applies row-level security, creates buckets, seeds demo data (runs once)
#   api    : NestJS API on :4000 (compiled with tsc so decorator metadata exists for dependency injection)
#   worker : BullMQ workers and loops
#   web    : Next.js workspace and shopper screens on :3000
# Build with Podman or Docker, e.g. `podman build --target api -t krepton-api .`

FROM docker.io/library/node:22-bookworm-slim AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

# Dependencies: copy only manifests first so this layer is cached until they change.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY apps/edge/package.json apps/edge/
COPY packages/db/package.json packages/db/
COPY packages/domain/package.json packages/domain/
COPY packages/shared/package.json packages/shared/
# Hoisted so compiled files under apps/*/dist can resolve the packages' dependencies (e.g. @prisma/client).
# The pnpm store lives in a build cache that survives between builds, so a changed package.json
# only downloads what is new instead of all ~1,000 packages again. (pnpm's store, not /root/.npm:
# this project installs with pnpm.)
RUN --mount=type=cache,id=krepton-pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --config.node-linker=hoisted --store-dir /pnpm/store --config.package-import-method=copy

FROM deps AS source
COPY . .
RUN pnpm --filter @krepton/db generate

# ---------- setup (one-shot) ----------
FROM source AS setup
RUN sed -i 's/\r$//' docker/setup.sh && chmod +x docker/setup.sh
CMD ["sh", "docker/setup.sh"]

# ---------- api ----------
FROM source AS api-build
RUN cd apps/api && pnpm run build && test -f dist/apps/api/src/main.js

FROM source AS api
COPY --from=api-build /app/apps/api/dist /app/apps/api/dist
ENV NODE_ENV=production PORT=4000
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["pnpm", "start"]

# ---------- worker ----------
FROM source AS worker
ENV NODE_ENV=production
WORKDIR /app/apps/worker
CMD ["pnpm", "exec", "tsx", "src/main.ts"]

# ---------- web ----------
FROM source AS web
# Next.js bakes rewrites in at build time: /api/* is proxied to the api container.
ARG API_INTERNAL_URL=http://api:4000
ENV API_PUBLIC_URL=${API_INTERNAL_URL} NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/apps/web
RUN pnpm exec next build
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["pnpm", "exec", "next", "start", "-p", "3000"]
