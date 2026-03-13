#!/usr/bin/env tsx
// =============================================================
// Infone Worker — Standalone AIP Server
//
// Like an Ants worker container:
//   POST /aip      → receive AIP messages (assign_task, cancel, …)
//   GET  /status   → return Agent Card (self-describing discovery)
//
// One process per agent_id. Role set via config.json → worker.agent_id
// or AGENT_ID env override.
// =============================================================

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import mysql from 'mysql2/promise'
import OpenAI from 'openai'
import { getConfig } from '@/lib/config'
import {
  getAgentConfig,
  workerConfigs,
} from '@/configs/agents'
import {
  AIP_VERSION,
  type AIPMessage,
  type AIPAck,
  type AIPAgentCard,
} from '@/lib/aip/types'

// ─────────────── Config ───────────────

const cfg = getConfig()
const AGENT_ID  = cfg.worker.agent_id || 'worker-assistant'
const PORT      = cfg.worker.port
const QUEEN_URL = cfg.ants.queen_url
const TRACE_LOG = cfg.ants.trace_log

// ─────────────── Agent Config ───────────────

const config = getAgentConfig(AGENT_ID)
if (!config) {
  console.error(`[Worker] Unknown AGENT_ID: ${AGENT_ID}`)
  console.error(`[Worker] Available: ${workerConfigs.map((c) => c.agent_id).join(', ')}`)
  process.exit(1)
}

log(`Loaded config: ${config.presentation.display_name} (${config.engine}/${config.model})`)

// ─────────────── MySQL ───────────────

let pool: mysql.Pool | null = null
try {
  pool = mysql.createPool({
    host: cfg.mysql.host,
    port: cfg.mysql.port,
    user: cfg.mysql.user,
    password: cfg.mysql.password,
    database: cfg.mysql.database,
    waitForConnections: true,
    connectionLimit: 5,
    charset: 'utf8mb4',
  })
  log('MySQL pool created')
} catch (e) {
  log(`WARNING: MySQL pool creation failed — running in dry-run mode: ${e}`)
}

// ─────────────── LLM Clients ───────────────

let deepseek: OpenAI | null = null
if (cfg.llm.deepseek.api_key) {
  deepseek = new OpenAI({
    baseURL: cfg.llm.deepseek.base_url,
    apiKey:  cfg.llm.deepseek.api_key,
  })
}

const anthropicReady = !!cfg.llm.anthropic.api_key

// ─────────────── Runtime State ───────────────

let status: 'idle' | 'busy' | 'error' = 'idle'
let currentTaskId: string | null = null
let tasksCompleted = 0
const startedAt = Date.now()
const runningTasks = new Map<string, AbortController>()

// ─────────────── Agent Card ───────────────

function buildAgentCard(): AIPAgentCard {
  return {
    agent_id:    config!.agent_id,
    role:        config!.role,
    namespace:   config!.namespace,
    version:     AIP_VERSION,
    presentation: config!.presentation,
    skills:      config!.skills,
    engine:      config!.engine,
    model:       config!.model,
    supported_versions: ['1.0'],
    status,
    current_task_id: currentTaskId,
    uptime_ms:   Date.now() - startedAt,
    total_tasks_completed: tasksCompleted,
  }
}

// ─────────────── AIP Message Handler ───────────────

async function handleAIP(msg: AIPMessage): Promise<AIPAck> {
  const ts = new Date().toISOString()

  switch (msg.action) {
    case 'assign_task': {
      if (!msg.task_id) {
        return { ok: false, message_id: msg.message_id, to: msg.from, status: 'rejected', error: 'task_id required', timestamp: ts }
      }
      if (status === 'busy') {
        return { ok: false, message_id: msg.message_id, to: msg.from, status: 'rejected', error: 'Worker busy', timestamp: ts }
      }
      executeTask(msg).catch((err) => log(`Task failed: ${err}`))
      return { ok: true, message_id: msg.message_id, to: msg.from, status: 'received', task_id: msg.task_id, timestamp: ts }
    }

    case 'cancel_task': {
      const ctrl = msg.task_id ? runningTasks.get(msg.task_id) : undefined
      if (ctrl) { ctrl.abort(); runningTasks.delete(msg.task_id!) }
      return { ok: true, message_id: msg.message_id, to: msg.from, status: 'received', timestamp: ts }
    }

    case 'query_status':
      return { ok: true, message_id: msg.message_id, to: msg.from, status: 'received', timestamp: ts }

    default:
      return { ok: false, message_id: msg.message_id, to: msg.from, status: 'rejected', error: `Unhandled action: ${msg.action}`, timestamp: ts }
  }
}

// ─────────────── Task Execution ───────────────

const DEEPSEEK_INPUT  = 0.27 / 1_000_000
const DEEPSEEK_OUTPUT = 1.10 / 1_000_000
const CLAUDE_INPUT    = 3.0  / 1_000_000
const CLAUDE_OUTPUT   = 15.0 / 1_000_000

async function executeTask(msg: AIPMessage): Promise<void> {
  const taskId   = msg.task_id!
  const traceId  = msg.trace_id || ''
  const payload  = (msg.payload || {}) as Record<string, unknown>
  const workerId = (payload.worker_id as string) || AGENT_ID
  const taskDesc = (payload.task_description as string) || msg.intent

  const abort = new AbortController()
  runningTasks.set(taskId, abort)
  status = 'busy'
  currentTaskId = taskId

  trace(traceId, 'run_task_start', { task_id: taskId, engine: config!.engine })

  await dbUpdate('tasks', taskId, { status: 'running', started_at: new Date().toISOString().slice(0, 19).replace('T', ' '), worker_id: workerId })
  await dbUpdate('workers', workerId, { status: 'busy', current_task_id: taskId })

  let totalCost = 0, totalIn = 0, totalOut = 0, resultText = ''

  try {
    await addLog(taskId, workerId, 'system', `[${config!.presentation.display_name}] 任务开始 (${config!.engine})`, traceId)

    if (config!.engine === 'claude-code' && anthropicReady) {
      const r = await runClaude(taskDesc, taskId, workerId, traceId)
      totalCost = r.cost; totalIn = r.input; totalOut = r.output; resultText = r.text
    } else if (deepseek) {
      const r = await runDeepSeek(taskDesc, taskId, workerId, traceId)
      totalCost = r.cost; totalIn = r.input; totalOut = r.output; resultText = r.text
    } else {
      throw new Error('No LLM client available for this engine')
    }

    await dbUpdate('tasks', taskId, {
      status: 'completed', result: resultText,
      cost_usd: totalCost, input_tokens: totalIn, output_tokens: totalOut,
      completed_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    })
    await dbUpdate('workers', workerId, { status: 'idle', current_task_id: null })

    if (pool) {
      const costId = crypto.randomUUID()
      await pool.execute(
        'INSERT INTO cost_records (id, task_id, worker_id, goal_id, model, input_tokens, output_tokens, cost_usd) VALUES (?,?,?,?,?,?,?,?)',
        [costId, taskId, workerId, (payload.goal_id as string) || null, config!.model, totalIn, totalOut, totalCost]
      ).catch(() => {})
    }

    await addLog(taskId, workerId, 'system', `任务完成 cost=$${totalCost.toFixed(6)} tokens=${totalIn}+${totalOut}`, traceId)
    await reportToQueen(taskId, traceId, resultText, true, totalCost)

    tasksCompleted++
    trace(traceId, 'run_task_done', { task_id: taskId, cost: totalCost })

  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    await addLog(taskId, workerId, 'error', `任务失败: ${error}`, traceId)
    await dbUpdate('tasks', taskId, { status: 'failed', error_message: error })
    await dbUpdate('workers', workerId, { status: 'idle', current_task_id: null })
    await reportToQueen(taskId, traceId, error, false)
    trace(traceId, 'error', { task_id: taskId, error })
  } finally {
    runningTasks.delete(taskId)
    status = 'idle'
    currentTaskId = null
  }
}

// ─────────────── DeepSeek Engine ───────────────

async function runDeepSeek(task: string, taskId: string, workerId: string, traceId: string) {
  const response = await deepseek!.chat.completions.create({
    model: cfg.llm.deepseek.model,
    messages: [
      { role: 'system', content: config!.system_prompt },
      { role: 'user',   content: task },
    ],
    max_tokens: 4096,
    temperature: 0.3,
  })

  const text   = response.choices[0]?.message?.content || ''
  const usage  = response.usage
  const input  = usage?.prompt_tokens || 0
  const output = usage?.completion_tokens || 0
  const cost   = input * DEEPSEEK_INPUT + output * DEEPSEEK_OUTPUT

  await addLog(taskId, workerId, 'text', text, traceId)
  await emitArtifacts(taskId, workerId, text, traceId)
  return { text, cost, input, output }
}

// ─────────────── Claude Engine ───────────────

async function runClaude(task: string, taskId: string, workerId: string, traceId: string) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({
    apiKey: cfg.llm.anthropic.api_key,
    baseURL: cfg.llm.anthropic.base_url,
  })

  const response = await client.messages.create({
    model: cfg.llm.anthropic.model,
    max_tokens: 4096,
    system: config!.system_prompt,
    messages: [{ role: 'user', content: task }],
  })

  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => ('text' in b ? (b as { text: string }).text : ''))
    .join('')

  const input  = response.usage.input_tokens
  const output = response.usage.output_tokens
  const cost   = input * CLAUDE_INPUT + output * CLAUDE_OUTPUT

  await addLog(taskId, workerId, 'text', text, traceId)
  await emitArtifacts(taskId, workerId, text, traceId)
  return { text, cost, input, output }
}

// ─────────────── Helpers ───────────────

async function dbUpdate(table: string, id: string, data: Record<string, unknown>) {
  if (!pool) return
  const keys = Object.keys(data)
  const sets = keys.map((k) => `\`${k}\` = ?`).join(', ')
  const vals: (string | number | null)[] = keys.map((k) => {
    const v = data[k]
    if (v === null || v === undefined) return null
    if (typeof v === 'object') return JSON.stringify(v)
    if (typeof v === 'number') return v
    return String(v)
  })
  const sql = `UPDATE \`${table}\` SET ${sets} WHERE id = ?`
  await pool.execute(sql, [...vals, id]).catch((e: unknown) => log(`DB ${table} failed: ${e}`))
}

async function addLog(taskId: string, workerId: string, logType: string, content: string, traceId: string) {
  if (!pool) { log(`[LOG:${logType}] ${content}`); return }
  const id = crypto.randomUUID()
  await pool.execute(
    'INSERT INTO task_logs (id, task_id, worker_id, log_type, content, trace_id, agent_id, metadata) VALUES (?,?,?,?,?,?,?,?)',
    [id, taskId, workerId, logType, content, traceId, AGENT_ID, JSON.stringify({ agent_id: AGENT_ID, trace_id: traceId })]
  ).catch(() => {})
}

async function emitArtifacts(taskId: string, workerId: string, content: string, traceId: string) {
  const urls = content.match(/https?:\/\/[^\s)>\]]+/g)
  if (urls?.length) {
    await addLog(taskId, workerId, 'artifact', `浏览页面: ${urls[0]}`, traceId)
  }
  if (content.includes('# ') && content.length > 200) {
    const truncated = content.length > 50000 ? content.slice(0, 50000) + '\n\n...(已截断)' : content
    if (pool) {
      const id = crypto.randomUUID()
      await pool.execute(
        'INSERT INTO task_logs (id, task_id, worker_id, log_type, content, trace_id, agent_id, metadata) VALUES (?,?,?,?,?,?,?,?)',
        [id, taskId, workerId, 'artifact', '更新文档', traceId, AGENT_ID, JSON.stringify({ tool: 'editor', filename: '工作文档.md', content: truncated, agent_id: AGENT_ID, trace_id: traceId })]
      ).catch(() => {})
    }
  }
}

async function reportToQueen(taskId: string, traceId: string, result: string, success: boolean, cost?: number) {
  try {
    await fetch(`${QUEEN_URL}/api/aip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: AIP_VERSION,
        message_id: `msg-${crypto.randomUUID()}`,
        from: AGENT_ID, to: 'queen',
        action: 'report_result',
        intent: success ? 'Task completed' : 'Task failed',
        task_id: taskId, trace_id: traceId,
        payload: { success, result, cost_usd: cost },
      }),
    })
  } catch (err) { log(`Report to Queen failed: ${err}`) }
}

function trace(traceId: string, event: string, data: Record<string, unknown> = {}) {
  if (!TRACE_LOG) return
  console.log(JSON.stringify({ ts: new Date().toISOString(), trace_id: traceId, agent_id: AGENT_ID, event, ...data }))
}

function log(msg: string) { console.log(`[${AGENT_ID}] ${msg}`) }

// ─────────────── HTTP Server ───────────────

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => { data += chunk })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

function jsonRes(res: ServerResponse, code: number, body: unknown) {
  const payload = JSON.stringify(body)
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) })
  res.end(payload)
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`)
  const method = req.method || 'GET'

  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept')
  if (method === 'OPTIONS') { res.writeHead(204); res.end(); return }

  try {
    if (method === 'GET' && (url.pathname === '/status' || url.pathname === '/v1/status')) {
      jsonRes(res, 200, buildAgentCard()); return
    }
    if (method === 'POST' && (url.pathname === '/aip' || url.pathname === '/v1/aip')) {
      const body = await readBody(req)
      const msg = JSON.parse(body) as AIPMessage
      const ack = await handleAIP(msg)
      jsonRes(res, ack.ok ? 200 : 400, ack); return
    }
    if (method === 'GET' && url.pathname === '/health') {
      jsonRes(res, 200, { ok: true, agent_id: AGENT_ID, status }); return
    }
    jsonRes(res, 404, { error: 'Not found', endpoints: ['GET /status', 'POST /aip', 'GET /health'] })
  } catch (err) {
    log(`Request error: ${err}`)
    jsonRes(res, 500, { error: String(err) })
  }
})

server.listen(PORT, '0.0.0.0', () => {
  log(`AIP worker on 0.0.0.0:${PORT}`)
  log(`  POST /aip     — receive tasks`)
  log(`  GET  /status   — agent card`)
  log(`  Queen: ${QUEEN_URL}`)
})

// ─────────────── Graceful Shutdown ───────────────

let shuttingDown = false
const DRAIN_TIMEOUT_MS = 30_000

async function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  log(`${signal} received — draining ${runningTasks.size} task(s)…`)

  server.close()

  if (runningTasks.size > 0) {
    const deadline = Date.now() + DRAIN_TIMEOUT_MS
    while (runningTasks.size > 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 500))
    }
    if (runningTasks.size > 0) {
      log(`Drain timeout — aborting ${runningTasks.size} remaining task(s)`)
      for (const [id, ctrl] of runningTasks) {
        ctrl.abort()
        runningTasks.delete(id)
      }
    }
  }

  if (pool) await pool.end().catch(() => {})
  log('Shutdown complete')
  process.exit(0)
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
