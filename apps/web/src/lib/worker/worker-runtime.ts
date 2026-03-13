import { query, queryOne, insertRow, insertRows, updateRow } from '@/lib/db'
import { getConfig } from '@/lib/config'
import { getRouter } from '@/lib/aip/router'
import { buildAck, buildReportResult, buildRequestInput } from '@/lib/aip/message'
import { childSpan, emitTrace, startTimer, type TraceContext } from '@/lib/aip/trace'
import { getAgentConfig, type AgentConfig } from '@/configs/agents'
import { getWorkerRegistry } from './registry'
import { getCostTracker } from '@/lib/agent/cost-tracker'
import { createLogger } from '@/lib/logger'
import type { AIPAck, AIPMessage, AIPSSEEvent } from '@/lib/aip/types'
import type { WorkerType } from '@/types/database'
import llm, { MODELS } from '@/lib/llm/client'
declare const __non_webpack_require__: ((id: string) => unknown) | undefined
const _fs = (() => { try { return (__non_webpack_require__ ?? (() => null))('fs') as { mkdirSync: (p: string, o?: { recursive?: boolean }) => void } | null } catch { return null } })()

// ------ Worker Runtime ------
// Each worker is a logical AIP agent that receives assign_task and returns report_result.
// Equivalent to an Ants worker container's POST /aip handler.

const PRICE_PER_INPUT_TOKEN = 0.27 / 1_000_000
const PRICE_PER_OUTPUT_TOKEN = 1.10 / 1_000_000
const CLAUDE_PRICE_PER_INPUT_TOKEN = 3.0 / 1_000_000
const CLAUDE_PRICE_PER_OUTPUT_TOKEN = 15.0 / 1_000_000

export function createWorkerHandler(agentId: string): (msg: AIPMessage) => Promise<AIPAck> {
  return async (msg: AIPMessage): Promise<AIPAck> => {
    const config = getAgentConfig(agentId)
    if (!config) {
      return buildAck(msg, 'rejected', undefined, `Unknown agent: ${agentId}`)
    }

    switch (msg.action) {
      case 'assign_task':
        return handleAssignTask(msg, config)

      case 'cancel_task':
        return handleCancelTask(msg)

      case 'provide_input':
        return handleProvideInput(msg)

      case 'query_status':
        return buildAck(msg, 'received')

      default:
        return buildAck(msg, 'rejected', undefined, `Worker does not handle: ${msg.action}`)
    }
  }
}

export function createWorkerStreamHandler(agentId: string): (msg: AIPMessage) => AsyncGenerator<AIPSSEEvent> {
  return async function* (msg: AIPMessage): AsyncGenerator<AIPSSEEvent> {
    const config = getAgentConfig(agentId)
    if (!config) {
      yield { event: 'error', data: { error: `Unknown agent: ${agentId}` } }
      return
    }

    if (msg.action !== 'assign_task') {
      yield { event: 'error', data: { error: `Streaming only supported for assign_task` } }
      return
    }

    yield* executeTaskStreaming(msg, config)
  }
}

// ------ Task Execution ------

async function handleAssignTask(msg: AIPMessage, config: AgentConfig): Promise<AIPAck> {
  const taskId = msg.task_id
  if (!taskId) {
    return buildAck(msg, 'rejected', undefined, 'assign_task requires task_id')
  }

  const payload = msg.payload as {
    goal_id: string
    worker_id: string
    worker_type: WorkerType
    task_description: string
  }

  // Check budget constraints
  const budgetConstraint = msg.governance?.constraints?.find((c) => c.key === 'max_cost_usd')
  const maxCost = budgetConstraint ? Number(budgetConstraint.value) : config.cost_limit_usd

  // Fire and forget — run task asynchronously
  const traceCtx: TraceContext = {
    trace_id: msg.trace_id || '',
    agent_id: config.agent_id,
    span_id: `span-worker-${taskId}`,
  }

  const wlog = createLogger(`Worker:${config.agent_id}`)
  runTask(config, payload, taskId, traceCtx, maxCost, msg.from).catch((err) => {
    wlog.error(`Task ${taskId} uncaught failure`, { error: err instanceof Error ? err.message : String(err) })
  })

  return buildAck(msg, 'received', taskId)
}

async function runTask(
  config: AgentConfig,
  payload: { goal_id: string; worker_id: string; worker_type: WorkerType; task_description: string },
  taskId: string,
  traceCtx: TraceContext,
  maxCostUsd: number,
  queenId: string
): Promise<void> {
  const costTracker = getCostTracker()
  const registry = getWorkerRegistry()
  const router = getRouter()

  const { goal_id: goalId, worker_id: workerId, worker_type: workerType, task_description: taskDescription } = payload

  emitTrace(traceCtx, 'run_task_start', { task_id: taskId, engine: config.engine })
  const elapsed = startTimer()

  const workspacePath = `/tmp/agent-workspaces/${taskId}`
  _fs?.mkdirSync(workspacePath, { recursive: true })

  // Update status
  await Promise.all([
    updateRow('tasks', taskId, { status: 'running', started_at: new Date().toISOString(), worker_id: workerId }),
    updateRow('workers', workerId, { status: 'busy', current_task_id: taskId, workspace_path: workspacePath }),
  ])

  registry.updateInstanceStatus(workerId, 'busy', taskId)

  let totalCost = 0
  let totalInputTokens = 0
  let totalOutputTokens = 0
  let resultText = ''

  const logBatch: { task_id: string; worker_id: string; log_type: string; content: string; metadata?: Record<string, unknown> }[] = []
  let lastFlush = Date.now()

  async function flushLogs() {
    if (logBatch.length === 0) return
    const batch = [...logBatch]
    logBatch.length = 0
    const flog = createLogger(`Worker:${config.agent_id}`)
    await insertRows('task_logs', batch).catch((err: unknown) => {
      flog.error('flushLogs failed', { error: String(err), batch_size: batch.length })
    })
  }

  async function addLog(logType: string, content: string, metadata?: Record<string, unknown>) {
    logBatch.push({
      task_id: taskId,
      worker_id: workerId,
      log_type: logType,
      content,
      metadata: { ...metadata, trace_id: traceCtx.trace_id, agent_id: config.agent_id },
    })
    if (Date.now() - lastFlush >= 500) {
      lastFlush = Date.now()
      await flushLogs()
    }
  }

  try {
    await addLog('system', `[${config.presentation.display_name}] 任务开始执行 (engine: ${config.engine})`)

    if (config.engine === 'claude-code') {
      // Claude Code path
      const result = await runClaudeCodeEngine(config, taskDescription, workerType, addLog, traceCtx)
      totalCost = result.costUsd
      totalInputTokens = result.inputTokens
      totalOutputTokens = result.outputTokens
      resultText = result.result
    } else {
      // DeepSeek path
      const result = await runDeepSeekEngine(config, taskDescription, workerType, addLog, traceCtx)
      totalCost = result.costUsd
      totalInputTokens = result.inputTokens
      totalOutputTokens = result.outputTokens
      resultText = result.result
    }

    await flushLogs()

    // Cost tracking
    costTracker.addEntry({
      taskId, workerId, goalId,
      model: config.model,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      costUsd: totalCost,
    })

    // Update completion
    await Promise.all([
      updateRow('tasks', taskId, {
        status: 'completed',
        result: resultText,
        cost_usd: totalCost,
        input_tokens: totalInputTokens,
        output_tokens: totalOutputTokens,
        completed_at: new Date().toISOString(),
      }),
      updateRow('workers', workerId, { status: 'idle', current_task_id: null }),
    ])

    registry.markTaskCompleted(workerId)

    // Report result back to Queen via AIP
    if (router.has(queenId)) {
      const resultMsg = buildReportResult(config.agent_id, queenId, {
        taskId, traceId: traceCtx.trace_id,
        result: resultText, success: true, costUsd: totalCost,
      })
      await router.send(resultMsg)
    }

    await addLog('system', `任务完成，成本: $${totalCost.toFixed(6)}, tokens: ${totalInputTokens}+${totalOutputTokens}`)
    await flushLogs()

    emitTrace(traceCtx, 'run_task_done', {
      task_id: taskId, success: true,
      cost_usd: totalCost, elapsed_ms: elapsed(),
    })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    await addLog('error', `任务执行失败: ${errorMessage}`)
    await flushLogs()

    await Promise.all([
      updateRow('tasks', taskId, { status: 'failed', error_message: errorMessage }),
      updateRow('workers', workerId, { status: 'idle', current_task_id: null }),
    ])

    registry.updateInstanceStatus(workerId, 'idle', null)

    // Report failure to Queen
    if (router.has(queenId)) {
      const resultMsg = buildReportResult(config.agent_id, queenId, {
        taskId, traceId: traceCtx.trace_id,
        result: errorMessage, success: false,
      })
      await router.send(resultMsg)
    }

    emitTrace(traceCtx, 'error', {
      task_id: taskId, error: errorMessage, elapsed_ms: elapsed(),
    })
  }
}

// ------ Engine Implementations ------

interface EngineResult {
  result: string
  costUsd: number
  inputTokens: number
  outputTokens: number
}

async function runDeepSeekEngine(
  config: AgentConfig,
  taskDescription: string,
  workerType: WorkerType,
  addLog: (type: string, content: string, meta?: Record<string, unknown>) => Promise<void>,
  traceCtx: TraceContext
): Promise<EngineResult> {
  const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: config.system_prompt || workerType.system_prompt },
    { role: 'user', content: taskDescription },
  ]

  const maxTurns = Math.min(config.max_turns || 3, 5)
  let totalCost = 0, totalInput = 0, totalOutput = 0, resultText = ''

  for (let turn = 0; turn < maxTurns; turn++) {
    await addLog('system', `第 ${turn + 1}/${maxTurns} 轮对话`)

    emitTrace(traceCtx, 'llm_call', { model: config.model, turn })

    const response = await llm.chat.completions.create({
      model: MODELS.chat,
      messages,
      max_tokens: 4096,
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content || ''
    const usage = response.usage

    if (usage) {
      totalInput += usage.prompt_tokens || 0
      totalOutput += usage.completion_tokens || 0
      totalCost += (usage.prompt_tokens || 0) * PRICE_PER_INPUT_TOKEN
        + (usage.completion_tokens || 0) * PRICE_PER_OUTPUT_TOKEN
    }

    await addLog('text', content)
    emitArtifactLogs(content, addLog)

    resultText = content
    messages.push({ role: 'assistant', content })
    break // Single turn for DeepSeek
  }

  return { result: resultText, costUsd: totalCost, inputTokens: totalInput, outputTokens: totalOutput }
}

async function runClaudeCodeEngine(
  config: AgentConfig,
  taskDescription: string,
  workerType: WorkerType,
  addLog: (type: string, content: string, meta?: Record<string, unknown>) => Promise<void>,
  traceCtx: TraceContext
): Promise<EngineResult> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { query: claudeQuery } = await import(/* webpackIgnore: true */ '@anthropic-ai/claude-agent-sdk')
  type SDKMessage = { type: string; message?: unknown; total_cost_usd?: number; result?: string }

  let systemPrompt = config.system_prompt || workerType.system_prompt || ''
  if (workerType.claude_md) {
    systemPrompt += `\n\n## 工作指南\n${workerType.claude_md}`
  }

  let totalCost = 0, totalInput = 0, totalOutput = 0, resultText = ''

  const queryStream = claudeQuery({
    prompt: taskDescription,
    options: {
      systemPrompt,
      maxTurns: config.max_turns || 50,
      model: config.model || getConfig().llm.anthropic.model,
    },
  })

  for await (const event of queryStream) {
    const msg = event as SDKMessage

    if (msg.type === 'assistant') {
      const message = msg.message as { content: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number } }
      const textContent = message.content.filter((b) => b.type === 'text').map((b) => b.text || '').join('')

      if (textContent) {
        await addLog('text', textContent)
        emitArtifactLogs(textContent, addLog)
        resultText = textContent
      }

      if (message.usage) {
        totalInput += message.usage.input_tokens || 0
        totalOutput += message.usage.output_tokens || 0
      }

      emitTrace(traceCtx, 'llm_call', { model: config.model, type: 'assistant' })
    } else if (msg.type === 'result') {
      const resultMsg = msg as unknown as { total_cost_usd?: number; result?: string }
      totalCost = resultMsg.total_cost_usd
        || (totalInput * CLAUDE_PRICE_PER_INPUT_TOKEN + totalOutput * CLAUDE_PRICE_PER_OUTPUT_TOKEN)
      if (resultMsg.result) resultText = resultMsg.result
    }
  }

  return { result: resultText, costUsd: totalCost, inputTokens: totalInput, outputTokens: totalOutput }
}

// ------ Streaming Handler ------

async function* executeTaskStreaming(msg: AIPMessage, config: AgentConfig): AsyncGenerator<AIPSSEEvent> {
  yield { event: 'status', data: { task_id: msg.task_id, state: 'working', progress: 0 } }
  yield { event: 'message', data: { intent: `[${config.presentation.display_name}] 开始执行任务` } }

  // Actual execution is async (fire and forget), stream polls DB for logs
  let lastLogId = ''
  let done = false

  while (!done) {
    await new Promise((r) => setTimeout(r, 1000))

    let logSql = 'SELECT * FROM task_logs WHERE task_id = ?'
    const logParams: unknown[] = [msg.task_id!]
    if (lastLogId) {
      logSql += ' AND id > ?'
      logParams.push(lastLogId)
    }
    logSql += ' ORDER BY created_at ASC LIMIT 50'

    const logs = await query(logSql, logParams)

    for (const logEntry of logs) {
      lastLogId = logEntry.id as string

      if (logEntry.log_type === 'artifact') {
        yield { event: 'artifact', data: { name: logEntry.content, metadata: logEntry.metadata } }
      } else {
        yield { event: 'message', data: { log_type: logEntry.log_type, content: logEntry.content } }
      }
    }

    // Check task status
    const task = await queryOne<{ status: string }>(
      'SELECT status FROM tasks WHERE id = ?',
      [msg.task_id!]
    )

    if (task && ['completed', 'failed', 'cancelled'].includes(task.status)) {
      done = true
      yield {
        event: 'done',
        data: { ok: task.status === 'completed', task_id: msg.task_id, state: task.status },
      }
    }
  }
}

// ------ Utilities ------

async function emitArtifactLogs(
  content: string,
  addLog: (type: string, content: string, meta?: Record<string, unknown>) => Promise<void>
) {
  const urls = content.match(/https?:\/\/[^\s)>\]]+/g)
  if (urls?.length) {
    await addLog('artifact', `浏览页面: ${urls[0]}`, { tool: 'browser', url: urls[0] })
  }

  if (content.includes('# ') && content.length > 200) {
    const truncated = content.length > 50000 ? content.slice(0, 50000) + '\n\n...(已截断)' : content
    await addLog('artifact', '更新文档', { tool: 'editor', filename: '工作文档.md', content: truncated })
  }
}

async function handleCancelTask(msg: AIPMessage): Promise<AIPAck> {
  if (!msg.task_id) {
    return buildAck(msg, 'rejected', undefined, 'cancel_task requires task_id')
  }
  const { getAgentManager } = await import('@/lib/agent/agent-manager')
  const stopped = await getAgentManager().stopAgent(msg.task_id)
  return buildAck(msg, stopped ? 'received' : 'rejected', msg.task_id)
}

async function handleProvideInput(msg: AIPMessage): Promise<AIPAck> {
  if (!msg.task_id) {
    return buildAck(msg, 'rejected', undefined, 'provide_input requires task_id')
  }
  await updateRow('tasks', msg.task_id, { status: 'running' })
  await insertRow('task_logs', {
    task_id: msg.task_id,
    log_type: 'system',
    content: `收到用户输入: ${msg.intent}`,
    metadata: { from: msg.from, payload: msg.payload },
  })
  return buildAck(msg, 'received', msg.task_id)
}
