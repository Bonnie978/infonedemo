#!/bin/sh
# ─────────────────────────────────────────────
# Infone Colony Entrypoint
# Role is determined by AGENT_ROLE env var.
#   queen  → Next.js (dashboard + orchestrator)
#   worker → Standalone AIP server (tsx)
# ─────────────────────────────────────────────
set -e

ROLE="${AGENT_ROLE:-queen}"

if [ "$ROLE" = "queen" ]; then
  echo "╔══════════════════════════════════════╗"
  echo "║  👑  Infone Queen                    ║"
  echo "║  AIP-powered Agent Colony            ║"
  echo "║  Port: ${PORT:-3000}                         ║"
  echo "╚══════════════════════════════════════╝"

  # Auto-spawn workers if Docker socket available
  if [ "${ANTS_AUTO_SPAWN:-0}" = "1" ] && [ -S /var/run/docker.sock ]; then
    echo "[Queen] Auto-spawning workers from config..."
    cd /app/apps/web && npx tsx server/spawn.ts &
  fi

  # Start Next.js standalone server
  cd /app
  exec node apps/web/server.js

else
  echo "╔══════════════════════════════════════╗"
  echo "║  🐜  Infone Worker: ${AGENT_ID:-$ROLE}"
  echo "║  AIP endpoint: POST /aip             ║"
  echo "║  Port: ${PORT:-8000}                         ║"
  echo "╚══════════════════════════════════════╝"

  cd /app/apps/web
  exec npx tsx server/worker-server.ts
fi
