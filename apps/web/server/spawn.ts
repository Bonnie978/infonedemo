#!/usr/bin/env tsx
// =============================================================
// Queen Auto-Spawn — Birth workers from configs/agents/
//
// Reads config.json → creates Docker containers → workers join colony.
// Requires Docker socket mounted at /var/run/docker.sock
//
// Usage (inside queen container):
//   npx tsx server/spawn.ts
// =============================================================

import { request as httpRequest, type RequestOptions } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { workerConfigs } from '@/configs/agents'

const DOCKER_SOCKET = '/var/run/docker.sock'

function loadSpawnConfig() {
  const paths = [
    resolve(process.cwd(), 'config.json'),
    resolve(process.cwd(), '../../config.json'),
  ]
  for (const p of paths) {
    try { return JSON.parse(readFileSync(p, 'utf-8')) } catch { continue }
  }
  return {}
}

const spawnCfg = loadSpawnConfig()

const IMAGE     = spawnCfg.ants?.image          || 'infone:latest'
const NETWORK   = spawnCfg.ants?.colony_network || 'infone_colony'
const QUEEN_URL = spawnCfg.ants?.queen_url      || 'http://queen:3000'

// ─────────────── Docker API Client (Unix Socket) ───────────────

function docker(method: string, path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    const opts: RequestOptions = {
      socketPath: DOCKER_SOCKET,
      path,
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
    }

    const req = httpRequest(opts, (res) => {
      let raw = ''
      res.on('data', (chunk) => { raw += chunk })
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode || 0, data: raw ? JSON.parse(raw) : {} })
        } catch {
          resolve({ status: res.statusCode || 0, data: raw })
        }
      })
    })

    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

// ─────────────── Helpers ───────────────

function buildEnvList(agentId: string): string[] {
  return [
    `AGENT_ROLE=worker`,
    `AGENT_ID=${agentId}`,
    `PORT=8000`,
    `QUEEN_URL=${QUEEN_URL}`,
    `CONFIG_JSON=${JSON.stringify(spawnCfg)}`,
  ]
}

function containerName(agentId: string): string {
  return `infone-${agentId}`
}

async function containerExists(name: string): Promise<boolean> {
  const { status } = await docker('GET', `/containers/${name}/json`)
  return status === 200
}

async function containerRunning(name: string): Promise<boolean> {
  const { status, data } = await docker('GET', `/containers/${name}/json`)
  if (status !== 200) return false
  return (data as { State?: { Running?: boolean } })?.State?.Running === true
}

async function ensureNetwork(): Promise<void> {
  const { status } = await docker('GET', `/networks/${NETWORK}`)
  if (status === 200) { log(`Network ${NETWORK} exists`); return }

  log(`Creating network ${NETWORK}`)
  await docker('POST', '/networks/create', { Name: NETWORK, Driver: 'bridge' })
}

// ─────────────── Spawn Logic ───────────────

async function spawnWorker(agentId: string): Promise<void> {
  const name = containerName(agentId)

  if (await containerRunning(name)) {
    log(`${name} already running — skipping`)
    return
  }

  if (await containerExists(name)) {
    log(`Removing stopped container ${name}`)
    await docker('DELETE', `/containers/${name}?force=true`)
  }

  log(`Spawning ${name} from image ${IMAGE}`)

  const { status, data } = await docker('POST', `/containers/create?name=${name}`, {
    Image: IMAGE,
    Env: buildEnvList(agentId),
    ExposedPorts: { '8000/tcp': {} },
    HostConfig: {
      NetworkMode: NETWORK,
      RestartPolicy: { Name: 'unless-stopped' },
    },
    Healthcheck: {
      Test: ['CMD', 'curl', '-f', 'http://localhost:8000/status'],
      Interval: 10_000_000_000,
      Timeout:   5_000_000_000,
      StartPeriod: 20_000_000_000,
      Retries: 3,
    },
    Labels: {
      'infone.role': 'worker',
      'infone.agent_id': agentId,
      'infone.colony': 'infone',
    },
  })

  if (status !== 201) {
    log(`Failed to create ${name}: ${JSON.stringify(data)}`)
    return
  }

  const containerId = (data as { Id: string }).Id
  const { status: startStatus } = await docker('POST', `/containers/${containerId}/start`)
  if (startStatus === 204 || startStatus === 304) {
    log(`${name} started (${containerId.slice(0, 12)})`)
  } else {
    log(`Failed to start ${name}: status ${startStatus}`)
  }
}

async function waitForHealthy(agentId: string, timeoutMs = 60_000): Promise<boolean> {
  const name = containerName(agentId)
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const { status, data } = await docker('GET', `/containers/${name}/json`)
      if (status === 200) {
        const health = (data as { State?: { Health?: { Status?: string } } })?.State?.Health?.Status
        if (health === 'healthy') return true
      }
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 2000))
  }
  return false
}

// ─────────────── Main ───────────────

function log(msg: string) { console.log(`[Spawn] ${msg}`) }

async function main() {
  log(`╔══════════════════════════════════════════╗`)
  log(`║  Queen Auto-Spawn                        ║`)
  log(`║  Image: ${IMAGE.padEnd(30)}║`)
  log(`║  Network: ${NETWORK.padEnd(28)}║`)
  log(`║  Workers: ${workerConfigs.length}                            ║`)
  log(`╚══════════════════════════════════════════╝`)

  await ensureNetwork()

  for (const config of workerConfigs) {
    try {
      await spawnWorker(config.agent_id)
    } catch (err) {
      log(`Error spawning ${config.agent_id}: ${err}`)
    }
  }

  log('Waiting for workers to become healthy...')
  const results = await Promise.all(
    workerConfigs.map(async (config) => {
      const healthy = await waitForHealthy(config.agent_id)
      log(`  ${config.agent_id}: ${healthy ? '✓ healthy' : '✗ unhealthy'}`)
      return { agentId: config.agent_id, healthy }
    })
  )

  const allHealthy = results.every((r) => r.healthy)
  log(allHealthy ? 'All workers healthy — colony ready.' : 'Some workers unhealthy — check logs.')
}

main().catch((err) => {
  log(`Fatal: ${err}`)
  process.exit(1)
})
