import { query, type SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { createAdminSupabase } from '@/lib/supabase/server'
import { getCostTracker } from './cost-tracker'
import type { AgentRunConfig, AgentRunResult } from './agent-runner'

// Claude Code 定价 (Sonnet)
const CLAUDE_PRICE_PER_INPUT_TOKEN = 3.0 / 1_000_000
const CLAUDE_PRICE_PER_OUTPUT_TOKEN = 15.0 / 1_000_000

export async function runClaudeCodeAgent(config: AgentRunConfig): Promise<AgentRunResult> {
  const { taskId, workerId, goalId, workerType, taskDescription, abortSignal } = config
  const supabase = createAdminSupabase()
  const costTracker = getCostTracker()

  // 更新任务和员工状态
  await Promise.all([
    supabase
      .from('tasks')
      .update({ status: 'running', started_at: new Date().toISOString(), worker_id: workerId })
      .eq('id', taskId),
    supabase
      .from('workers')
      .update({ status: 'busy', current_task_id: taskId })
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
      console.error('[claude-code-runner] flushLogs 写入失败:', err)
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
    await addLog('system', `[Claude Code] 任务开始执行: ${taskDescription}`)

    // 构造系统提示（合并所有 MD 配置）
    let systemPrompt = workerType.system_prompt || ''
    if (workerType.soul_md) {
      systemPrompt += `\n\n## 风格人设\n${workerType.soul_md}`
    }
    if (workerType.constraint_md) {
      systemPrompt += `\n\n## 约束规则\n${workerType.constraint_md}`
    }
    if (workerType.claude_md) {
      systemPrompt += `\n\n## 工作指南\n${workerType.claude_md}`
    }

    // 通过 Claude Agent SDK 执行
    const abortController = new AbortController()
    if (abortSignal) {
      abortSignal.addEventListener('abort', () => abortController.abort())
    }

    const queryStream = query({
      prompt: taskDescription,
      options: {
        systemPrompt,
        maxTurns: workerType.max_turns || 50,
        model: workerType.model || 'claude-sonnet-4-20250514',
        abortController,
      },
    })

    for await (const event of queryStream) {
      const msg = event as SDKMessage

      if (msg.type === 'assistant') {
        // Assistant 消息
        const message = msg.message as { content: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number } }
        const textContent = message.content
          .filter((b) => b.type === 'text')
          .map((b) => b.text || '')
          .join('')

        if (textContent) {
          await addLog('text', textContent)

          // 检测结果中的 URL，产生浏览器 artifact
          const urls = textContent.match(/https?:\/\/[^\s)>\]]+/g)
          if (urls?.length) {
            await addLog('artifact', `浏览页面: ${urls[0]}`, { tool: 'browser', url: urls[0] })
          }

          // 如果结果是 Markdown 格式文档（含标题且较长），作为文档 artifact
          // 截断到 50KB 防止 metadata 过大导致 DB 写入失败
          if (textContent.includes('# ') && textContent.length > 200) {
            const truncated = textContent.length > 50000 ? textContent.slice(0, 50000) + '\n\n...(已截断)' : textContent
            await addLog('artifact', '更新文档', { tool: 'editor', filename: '工作文档.md', content: truncated })
          }

          resultText = textContent
        }

        // 统计 token
        if (message.usage) {
          totalInputTokens += message.usage.input_tokens || 0
          totalOutputTokens += message.usage.output_tokens || 0
        }
      } else if (msg.type === 'result') {
        // 最终结果
        const resultMsg = msg as unknown as {
          type: 'result'
          total_cost_usd?: number
          result?: string
          usage?: { input_tokens: number; output_tokens: number }
        }
        if (resultMsg.total_cost_usd) {
          totalCost = resultMsg.total_cost_usd
        } else {
          totalCost =
            totalInputTokens * CLAUDE_PRICE_PER_INPUT_TOKEN +
            totalOutputTokens * CLAUDE_PRICE_PER_OUTPUT_TOKEN
        }
        if (resultMsg.result) {
          resultText = resultMsg.result
        }
      }
    }

    await flushLogs()

    // 记录成本
    costTracker.addEntry({
      taskId,
      workerId,
      goalId,
      model: workerType.model || 'claude-sonnet-4-20250514',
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

    await addLog('system', `[Claude Code] 任务完成，成本: $${totalCost.toFixed(6)}, tokens: ${totalInputTokens}+${totalOutputTokens}`)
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

    await addLog('error', `[Claude Code] 任务执行失败: ${errorMessage}`)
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
