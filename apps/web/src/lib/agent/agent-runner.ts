import { query } from '@anthropic-ai/claude-agent-sdk'
import { createAdminSupabase } from '@/lib/supabase/server'
import { getCostTracker } from './cost-tracker'
import type { WorkerType } from '@/types/database'
import { mkdirSync } from 'fs'

export interface AgentRunConfig {
  taskId: string
  workerId: string
  goalId: string
  workerType: WorkerType
  taskDescription: string
}

export interface AgentRunResult {
  success: boolean
  result?: string
  error?: string
  costUsd: number
  inputTokens: number
  outputTokens: number
}

export async function runAgent(config: AgentRunConfig): Promise<AgentRunResult> {
  const { taskId, workerId, goalId, workerType, taskDescription } = config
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
    await supabase.from('task_logs').insert(batch)
  }

  async function addLog(logType: string, content: string, metadata?: Record<string, unknown>) {
    logBatch.push({
      task_id: taskId,
      worker_id: workerId,
      log_type: logType,
      content,
      metadata,
    })
    // 每500ms批量写入
    if (Date.now() - lastFlush >= 500) {
      lastFlush = Date.now()
      await flushLogs()
    }
  }

  try {
    await addLog('system', `任务开始执行: ${taskDescription}`)

    for await (const message of query({
      prompt: taskDescription,
      options: {
        cwd: workspacePath,
        systemPrompt: workerType.system_prompt,
        allowedTools: workerType.allowed_tools.length > 0 ? workerType.allowed_tools : ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
        maxTurns: workerType.max_turns || 30,
        maxBudgetUsd: workerType.cost_limit_usd || 1.0,
        permissionMode: 'bypassPermissions',
        allowDangerouslySkipPermissions: true,
      },
    })) {
      if ('result' in message) {
        resultText = message.result as string
        // 提取成本信息
        if ('total_cost_usd' in message) {
          totalCost = (message as Record<string, unknown>).total_cost_usd as number || 0
        }
        if ('usage' in message) {
          const usage = (message as Record<string, unknown>).usage as Record<string, number>
          totalInputTokens = usage?.input_tokens || 0
          totalOutputTokens = usage?.output_tokens || 0
        }
        await addLog('text', resultText)
      } else if (message.type === 'assistant') {
        // 助手消息 — 文本输出
        const msg = message as unknown as Record<string, unknown>
        const content = typeof msg.content === 'string'
          ? msg.content
          : JSON.stringify(msg.content)
        await addLog('text', content)
      } else if (message.type === 'system') {
        if (message.subtype === 'init') {
          await addLog('system', `Agent 会话初始化 (session: ${message.session_id})`)
        }
      }
    }

    // 最终刷新日志
    await flushLogs()

    // 记录成本
    if (totalCost > 0) {
      costTracker.addEntry({
        taskId,
        workerId,
        goalId,
        model: workerType.model,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        costUsd: totalCost,
      })
    }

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
        .update({
          status: 'idle',
          current_task_id: null,
          total_cost_usd: totalCost, // 将通过 SQL 累加
          total_tasks_completed: 1, // 将通过 SQL 累加
        })
        .eq('id', workerId),
    ])

    await addLog('system', `任务完成，成本: $${totalCost.toFixed(4)}`)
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

    // 更新失败状态
    await Promise.all([
      supabase
        .from('tasks')
        .update({ status: 'failed', error_message: errorMessage })
        .eq('id', taskId),
      supabase
        .from('workers')
        .update({ status: 'idle', current_task_id: null })
        .eq('id', workerId),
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
