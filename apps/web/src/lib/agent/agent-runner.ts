import llm, { MODELS } from '@/lib/llm/client'
import { createAdminSupabase } from '@/lib/supabase/server'
import { getCostTracker } from './cost-tracker'
import { runClaudeCodeAgent } from './claude-code-runner'
import type { WorkerType } from '@/types/database'
import { mkdirSync } from 'fs'

export interface AgentRunConfig {
  taskId: string
  workerId: string
  goalId: string
  workerType: WorkerType
  taskDescription: string
  abortSignal?: AbortSignal
}

export interface AgentRunResult {
  success: boolean
  result?: string
  error?: string
  costUsd: number
  inputTokens: number
  outputTokens: number
}

// DeepSeek 价格估算 (deepseek-chat)
const PRICE_PER_INPUT_TOKEN = 0.27 / 1_000_000   // $0.27/1M (cache miss)
const PRICE_PER_OUTPUT_TOKEN = 1.10 / 1_000_000   // $1.10/1M

export async function runAgent(config: AgentRunConfig): Promise<AgentRunResult> {
  // 根据引擎类型分发到不同执行路径
  if (config.workerType.engine === 'claude-code') {
    return runClaudeCodeAgent(config)
  }

  // 默认走 DeepSeek 路径
  return runDeepSeekAgent(config)
}

async function runDeepSeekAgent(config: AgentRunConfig): Promise<AgentRunResult> {
  const { taskId, workerId, goalId, workerType, taskDescription, abortSignal } = config
  const supabase = createAdminSupabase()
  const costTracker = getCostTracker()

  // 创建隔离工作目录
  const workspacePath = `/tmp/agent-workspaces/${taskId}`
  mkdirSync(workspacePath, { recursive: true })

  // 更新任务和员工状态
  await Promise.all([
    supabase
      .from('tasks')
      .update({ status: 'running', started_at: new Date().toISOString(), worker_id: workerId })
      .eq('id', taskId),
    supabase
      .from('workers')
      .update({ status: 'busy', current_task_id: taskId, workspace_path: workspacePath })
      .eq('id', workerId),
  ])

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
    try {
      await supabase.from('task_logs').insert(batch)
    } catch (err) {
      console.error('[agent-runner] flushLogs 写入失败:', err)
    }
  }

  async function addLog(logType: string, content: string, metadata?: Record<string, unknown>) {
    logBatch.push({ task_id: taskId, worker_id: workerId, log_type: logType, content, metadata })
    if (Date.now() - lastFlush >= 500) {
      lastFlush = Date.now()
      await flushLogs()
    }
  }

  try {
    await addLog('system', `任务开始执行: ${taskDescription}`)

    // 使用 DeepSeek 多轮对话模拟 Agent 执行
    // 由于没有内置工具，我们让 LLM 直接完成任务
    const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
      { role: 'system', content: workerType.system_prompt },
      { role: 'user', content: taskDescription },
    ]

    const maxTurns = Math.min(workerType.max_turns || 3, 5) // DeepSeek 限制轮次节省成本
    let turn = 0

    while (turn < maxTurns) {
      if (abortSignal?.aborted) {
        throw new Error('任务被用户中断')
      }

      turn++
      await addLog('system', `第 ${turn}/${maxTurns} 轮对话`)

      const response = await llm.chat.completions.create({
        model: MODELS.chat,
        messages,
        max_tokens: 4096,
        temperature: 0.3,
      })

      const choice = response.choices[0]
      const content = choice?.message?.content || ''
      const usage = response.usage

      if (usage) {
        totalInputTokens += usage.prompt_tokens || 0
        totalOutputTokens += usage.completion_tokens || 0
        const turnCost =
          (usage.prompt_tokens || 0) * PRICE_PER_INPUT_TOKEN +
          (usage.completion_tokens || 0) * PRICE_PER_OUTPUT_TOKEN
        totalCost += turnCost
      }

      await addLog('text', content)

      // 检测结果中的 URL，产生浏览器 artifact
      const urls = content.match(/https?:\/\/[^\s)>\]]+/g)
      if (urls?.length) {
        await addLog('artifact', `浏览页面: ${urls[0]}`, { tool: 'browser', url: urls[0] })
      }

      // 如果结果是 Markdown 格式文档（含标题且较长），作为文档 artifact
      // 截断到 50KB 防止 metadata 过大导致 DB 写入失败
      if (content.includes('# ') && content.length > 200) {
        const truncated = content.length > 50000 ? content.slice(0, 50000) + '\n\n...(已截断)' : content
        await addLog('artifact', '更新文档', { tool: 'editor', filename: '工作文档.md', content: truncated })
      }

      resultText = content
      messages.push({ role: 'assistant', content })

      // 单轮就足够了 — DeepSeek 没有工具调用，一次对话即完成
      // 如果需要后续追问可在此扩展
      break
    }

    await flushLogs()

    // 记录成本
    costTracker.addEntry({
      taskId,
      workerId,
      goalId,
      model: MODELS.chat,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      costUsd: totalCost,
    })

    // 更新任务完成状态
    await Promise.all([
      supabase
        .from('tasks')
        .update({
          status: 'completed',
          result: resultText,
          cost_usd: totalCost,
          input_tokens: totalInputTokens,
          output_tokens: totalOutputTokens,
          completed_at: new Date().toISOString(),
        })
        .eq('id', taskId),
      supabase
        .from('workers')
        .update({ status: 'idle', current_task_id: null })
        .eq('id', workerId),
    ])

    // 确保 worker 回到空闲
    await supabase
      .from('workers')
      .update({ status: 'idle', current_task_id: null })
      .eq('id', workerId)

    await addLog('system', `任务完成，成本: $${totalCost.toFixed(6)}, tokens: ${totalInputTokens}+${totalOutputTokens}`)
    await flushLogs()

    return {
      success: true,
      result: resultText,
      costUsd: totalCost,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)

    await addLog('error', `任务执行失败: ${errorMessage}`)
    await flushLogs()

    await Promise.all([
      supabase.from('tasks').update({ status: 'failed', error_message: errorMessage }).eq('id', taskId),
      supabase.from('workers').update({ status: 'idle', current_task_id: null }).eq('id', workerId),
    ])

    return {
      success: false,
      error: errorMessage,
      costUsd: totalCost,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
    }
  }
}
