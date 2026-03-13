# Changelog

All notable changes to the Infone Colony project.

Format follows [Keep a Changelog](https://keepachangelog.com/).
This project uses [Calendar Versioning](https://calver.org/): `YYYY.0M.MICRO`.

---

## [Unreleased]

### Changed — Database: Supabase → MySQL
- Replaced Supabase (PostgreSQL SaaS) with self-hosted MySQL 8.0 in Docker
- `lib/db.ts` — MySQL connection pool (`mysql2`) + query helpers (`query`, `queryOne`, `execute`, `insertRow`, etc.)
- `lib/schema.ts` — Auto-create database and all 12 tables on startup (`CREATE TABLE IF NOT EXISTS`)
- No migration files — tables are created automatically when the app starts
- Removed `@supabase/ssr` and `@supabase/supabase-js` dependencies
- Removed `lib/supabase/` directory and `.env.local`
- Realtime hooks (`useRealtimeTasks`, `useRealtimeWorkers`) now use API polling instead of Supabase Realtime
- `docker-compose.yml` — Added MySQL service, ports remapped to 21000+ range
- `config.json` — Replaced `supabase` section with `mysql` (host, port, user, password, database)
- `lib/logger.ts` — Structured logger with levels, color, file output (`LOG_FILE=1`)

### Added — Trace Observatory & Enhanced Dashboard
- `/trace` page — Global trace observatory: all goals with trace, status filters, progress bars, cost/token summary
- `/dispatch/[id]` page — Goal detail with full Trace timeline, task list with click-through drawer, stats cards
- `TraceTimeline` component — Vertical event timeline with color-coded icons per event type (AIP, trace, log)
- `TaskTraceDrawer` component — Slide-out sheet with per-task trace, result, and metadata tabs
- Enhanced `/dispatch` page — Now shows goal history with status badges, relative time, click to drill into trace
- `GET /api/goals/[id]/trace` — Unified trace endpoint: merges trace_events + aip_messages + task_logs into sorted timeline
- `GET /api/tasks/[id]/trace` — Per-task trace endpoint with full log + AIP message history
- `GET /api/traces` — Global trace list with task counts and cost summaries per goal
- Sidebar — Added "Trace Observatory" navigation entry

### Fixed — SHORTS Sweep (S-002 → S-016)
- **S-002** · Created `GET /api/goals/[id]` route — returns goal + tasks; fixes workspace page 404
- **S-003** · Wired `AbortSignal` from `AgentManager` into `runAgent()` — task stop now actually aborts LLM calls
- **S-004** · `syncConfigToDB()` upserts `configs/agents/` → `worker_types` table on bootstrap, eliminating config/DB drift
- **S-005** · Added `soul_md` / `constraint_md` to `WorkerType` interface + DB migration (`20260314000001`)
- **S-010** · Removed phantom `packages/*` from `pnpm-workspace.yaml`
- **S-016** · Added graceful shutdown to `worker-server.ts` — SIGTERM/SIGINT handler with 30s drain timeout

### Changed — Config: `.env` → `config.json`
- `lib/config.ts` — Unified config loader with JSON-first + env override fallback
- `config.json` (project root) — Single source of truth for all secrets and topology
- Eliminated all raw `process.env` reads across `lib/`, `api/`, `server/` (except browser-side `NEXT_PUBLIC_*`)
- `docker-compose.yml` — Reduced from ~140 LOC to ~90 LOC; services mount config.json instead of repeating env vars
- `Dockerfile` — Copies `config.json` into image
- `server/spawn.ts` — Reads config.json directly instead of forwarding env vars to child containers
- Removed `.env.example` and `configs/` directory

### Added — AIP Protocol Layer
- `lib/aip/types.ts` — Full AIP message envelope, Agent Card, governance types, colony status, SSE events
- `lib/aip/message.ts` — Message builder: `buildMessage`, `buildAssignTask`, `buildReportResult`, `buildRequestInput`
- `lib/aip/router.ts` — AIP message router with local dispatch + remote HTTP dual-mode
- `lib/aip/trace.ts` — Structured observability: `trace_id`, `span_id`, `TraceEvent`, `emitTrace`
- `lib/aip/bootstrap.ts` — Auto-register Queen + Workers at startup; Docker mode detects `WORKER_URLS` env

### Added — Queen Module (replaces dispatch/)
- `lib/queen/queen.ts` — Queen orchestrator: `handleInstruction`, `executeGoal`, AIP message handler
- `lib/queen/decomposer.ts` — Goal decomposition using agent configs (not DB hardcode)
- `lib/queen/scheduler.ts` — DAG topological sort, layer-based parallel scheduling

### Added — Worker Module
- `lib/worker/worker-runtime.ts` — Worker AIP handler: receives `assign_task`, runs LLM, reports `report_result`
- `lib/worker/registry.ts` — Worker registry + Agent Card builder for discovery

### Added — Agent Topology Config
- `configs/agents/index.ts` — Configuration-driven agent topology (Queen + 3 Workers with full AIP skill descriptors)

### Added — Docker / Containerization
- `Dockerfile` — Single image, dual role (`AGENT_ROLE=queen|worker`), multi-stage build
- `docker-compose.yml` — Full colony: queen + 3 workers on bridge network
- `server/entrypoint.sh` — Role-based entrypoint (queen → Next.js, worker → tsx)
- `server/worker-server.ts` — Standalone AIP HTTP server (~300 LOC, self-contained)
- `server/spawn.ts` — Auto-spawn workers via Docker socket API (Ants-style)
- `next.config.ts` — `output: "standalone"` for Docker deployment

### Added — API Endpoints
- `POST /api/aip` — Central AIP message endpoint (JSON + SSE streaming)
- `GET /api/status` — Colony status & Agent Card discovery (`?scope=colony|self`)
- `POST /api/instruction` — User instruction convenience entry
- `POST /api/workers/[id]/aip` — Per-worker AIP endpoint
- `GET /api/workers/[id]/status` — Per-worker Agent Card
- `POST /api/tasks/[id]/approve` — Governance: approve/deny tasks
- `GET /api/health` — Container healthcheck

### Added — Database
- `20260313000001_aip_integration.sql` — AIP fields on goals/tasks/workers, `aip_messages`, `trace_events`, `approval_records` tables

### Added — UI
- `/colony` page — Colony topology visualization + Agent Card gallery
- `ColonyStatusBadge` — Sidebar live colony indicator
- Task tree — Governance badges (needs approval / approved / denied), `input_required` state
- Dispatch page — Inline approve/deny workflow

### Changed
- `api/goals/route.ts` — Now uses Queen decomposer with trace context
- `api/goals/[id]/execute/route.ts` — Now uses Queen executor with governance check
- `sidebar.tsx` — Renamed to AIP/Ants terminology, added Colony nav + status badge
- `goal-input.tsx` — Queen branding, AIP protocol hint
- `task-tree.tsx` — Governance UI, AIP task states, trace_id display
- `types/database.ts` — Added AIP fields, 3 new record types, expanded status enums

---

## [2026.03.1] — 2026-03-12

### Added
- Complete Digital Employee System MVP
- Goal decomposition via DeepSeek LLM
- Topological DAG scheduling with parallel execution
- Dual-engine agent runner (DeepSeek + Claude Code)
- Workspace dialog with SSE log viewer + browser/editor panels
- Cost tracking and analytics dashboard
- Report generation (daily/weekly/monthly)
- Supabase integration (9 core tables)
- shadcn/ui component library (20+ components)

### Infrastructure
- Turborepo monorepo with pnpm 9
- Next.js 16 App Router + React 19
- Tailwind CSS 4 + Recharts

---

## [2026.03.0] — 2026-03-12

### Added
- Initial project setup
- Monorepo structure (`apps/web` + `packages/shared`)
- Next.js 15 scaffold with shadcn/ui
- Initial README
