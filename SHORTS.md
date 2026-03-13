# Shorts — Gaps, Backlog & Priorities

What's missing, what's broken, what's next. Kept honest.

> Updated: 2026-03-14 (Trace Observatory)

---

## 🔴 Critical (blocks production use)

### S-001 · No authentication
All API routes use `service_role` key. No user login, no session, no RBAC.
Anyone with network access has full admin.

**Fix:** Add session-based auth or JWT. Scope goals/tasks to authenticated user.

---

## 🟡 Important (degrades experience)

### S-006 · Standalone worker-server.ts not integration-tested
Worker server imports via `@/` path aliases with `tsx`. Works in theory (tsx resolves tsconfig paths) but never verified in Docker build. May fail on import resolution.

**Fix:** Add CI step: `docker build --target production` + smoke test `curl /status`.

### S-007 · SSE log stream is polling, not push
`/api/tasks/[id]/stream` polls `task_logs` table every 1s. Under load this creates unnecessary DB queries. Latency floor = 1s.

**Fix:** Use WebSocket push or Server-Sent Events from DB change detection.

### S-008 · Cost tracker batch flush can lose data
`CostTracker` flushes every 500ms. If the process crashes between flushes, pending entries are lost.

**Fix:** Write-ahead to a local buffer (or accept the loss for MVP scope).

---

## 🟢 Nice to have (future iterations)

### S-009 · No `/tasks` or `/market` pages
README v1 described these but they were never implemented. Sidebar doesn't link to them.

### S-011 · No rate limiting on AIP endpoints
`POST /api/aip` and `POST /api/instruction` accept unlimited requests.

### S-012 · Colony topology is static
`/colony` page shows config-defined agents. Doesn't reflect actual Docker container state. No dynamic discovery of remote workers.

**Future:** Queen polls worker `/status` endpoints and updates registry in real-time.

### S-013 · No artifact API
AIP spec defines `POST /v1/artifacts` and `GET /v1/artifacts/{id}` for file upload/download. Not implemented. Artifacts are currently embedded in `task_logs.metadata`.

### S-014 · Governance is approve-only
No `authority_weight` enforcement (higher-authority agents can override lower ones). No `constraints.deadline` enforcement. No policy engine.

### S-015 · Auto-spawn doesn't handle image rebuild
`spawn.ts` uses config `ants.image` but doesn't pull latest. If the image is rebuilt, existing worker containers run stale code.

**Future:** Add `--pull always` or image digest comparison.

---

## Resolved

| ID | Summary | Resolved in |
|----|---------|-------------|
| — | No per-task trace UI / dashboard drill-down | `[Unreleased]` — Trace Observatory, goal detail page, task trace drawer |
| S-002 | Missing `GET /api/goals/[id]` route → workspace 404 | `[Unreleased]` — created `api/goals/[id]/route.ts` |
| S-003 | `AbortSignal` not wired to agent execution | `[Unreleased]` — `AgentManager.startAgent` now passes `abortController.signal` to `runAgent` |
| S-004 | Worker types DB vs Config drift | `[Unreleased]` — `syncConfigToDB()` upserts configs → `worker_types` on bootstrap |
| S-005 | `claude-code-runner.ts` references non-existent `soul_md` / `constraint_md` | `[Unreleased]` — added fields to `WorkerType` interface + DB migration |
| S-010 | `packages/shared` referenced but empty | `[Unreleased]` — removed `packages/*` from `pnpm-workspace.yaml` |
| S-016 | No graceful shutdown in worker-server | `[Unreleased]` — SIGTERM/SIGINT handler with 30s drain timeout |
| — | Secrets scattered across `.env` files | `[Unreleased]` — `config.json` single source of truth |
| — | No AIP protocol layer | `[Unreleased]` — full AIP types, router, message builder |
| — | No agent discovery mechanism | `[Unreleased]` — Agent Card + `GET /status` |
| — | No governance / approval workflow | `[Unreleased]` — authority_weight, requires_approval, approve API |
| — | No trace/observability | `[Unreleased]` — trace_id, TraceEvent, structured logging |
| — | Agents are in-process functions, not services | `[Unreleased]` — standalone worker-server.ts + Docker |
| — | No containerization | `[Unreleased]` — Dockerfile, docker-compose, auto-spawn |
