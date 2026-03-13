# =============================================================
# Infone Colony — Single image, multiple roles.
#
# AGENT_ROLE=queen   → Next.js dashboard + Queen orchestrator
# AGENT_ROLE=worker  → Standalone AIP worker server
#
# Like Ants: one image, role determined at runtime by env var.
# Queen auto-spawns workers when ANTS_AUTO_SPAWN=1 + Docker socket.
# =============================================================

FROM node:20-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

# ---- Install dependencies ----
FROM base AS deps
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json ./apps/web/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ---- Build Next.js (queen) ----
FROM deps AS builder
WORKDIR /app
COPY . .
RUN pnpm --filter web build

# ---- Production image ----
FROM base AS production
WORKDIR /app
ENV NODE_ENV=production

# Copy dependency tree
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=deps /app/package.json ./package.json
COPY --from=deps /app/pnpm-workspace.yaml ./pnpm-workspace.yaml

# Copy built Next.js (standalone + static)
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public

# Copy source for worker server (tsx runs TS directly)
COPY apps/web/server ./apps/web/server
COPY apps/web/src ./apps/web/src
COPY apps/web/tsconfig.json ./apps/web/tsconfig.json
COPY apps/web/package.json ./apps/web/package.json

# Copy config.json (single source of truth for secrets + topology)
COPY config.json ./config.json

# tsx for running worker TypeScript directly
RUN pnpm add -g tsx

# Healthcheck adapts to role via PORT
# Queen: /api/status  Worker: /status
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:${PORT:-3000}/health || exit 1

# Default: queen mode
ENV AGENT_ROLE=queen
ENV PORT=3000
EXPOSE 3000

# Entrypoint decides role
COPY apps/web/server/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENTRYPOINT ["/entrypoint.sh"]
