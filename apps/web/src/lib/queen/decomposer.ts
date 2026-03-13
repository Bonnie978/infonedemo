import client, { MODELS } from '@/lib/llm/client'
import { query, queryOne, insertRow, updateRow } from '@/lib/db'
import { getWorkerConfigs, type AgentConfig } from '@/configs/agents'
import { emitTrace, type TraceContext } from '@/lib/aip/trace'
import type { TaskTreeNode, WorkerType } from '@/types/database'

export interface DecomposeResult {
  taskTree: TaskTreeNode[]
  tasks: Record<string, unknown>[]
}

export async function decomposeGoal(
  goalId: string,
  input: string,
  traceCtx: TraceContext
): Promise<DecomposeResult> {
  emitTrace(traceCtx, 'decompose_start', { goal_id: goalId, input })

  await updateRow('goals', goalId, {
    status: 'decomposing',
    trace_id: traceCtx.trace_id,
  })

  // Build worker capability list from config (not just DB)
  const workerConfigs = getWorkerConfigs()
  const configList = workerConfigs
    .map((wc) => {
      const skillNames = wc.skills.map((s) => s.name).join(', ')
      return `- ${wc.presentation.display_name} (agent_id: ${wc.agent_id}): ${wc.presentation.tagline}; 技能: ${skillNames}`
    })
    .join('\n')

  // Also get DB worker types for ID mapping
  const workerTypes = await query<WorkerType>('SELECT * FROM worker_types', [])

  const systemPrompt = `你是一个项目管理大管家（Queen）。你的任务是将用户的目标分解为可执行的任务树。

可用的 Worker Agent:
${configList}

请将目标分解为任务列表，每个任务分配给最合适的 Worker Agent。

输出格式要求 (严格 JSON):
{
  "tasks": [
    {
      "title": "任务标题",
      "description": "详细的任务描述，要足够具体以便 Worker 执行",
      "worker_type": "Worker 名称（必须是上面列出的 display_name 之一）",
      "agent_id": "对应的 agent_id",
      "priority": 0,
      "dependencies": [],
      "estimated_budget_usd": 0.1,
      "requires_approval": false
    }
  ]
}

规则:
1. 每个任务必须明确、可独立执行
2. dependencies 数组填写依赖的任务索引号 (0-based)
3. 控制在 2-6 个任务
4. 优先并行，仅在有数据依赖时才串行
5. 对高风险或高成本任务设置 requires_approval: true
6. 只输出 JSON，不要其他文本`

  const response = await client.chat.completions.create({
    model: MODELS.chat,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `目标: ${input}` },
    ],
    max_tokens: 4096,
    temperature: 0.3,
  })

  const text = response.choices[0]?.message?.content
  if (!text) {
    throw new Error('Queen 未返回有效响应')
  }

  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('无法解析任务分解结果')
  }

  const parsed = JSON.parse(jsonMatch[0]) as { tasks: (TaskTreeNode & { agent_id?: string; estimated_budget_usd?: number; requires_approval?: boolean })[] }
  const taskTree = parsed.tasks

  await updateRow('goals', goalId, { status: 'ready', task_tree: taskTree })

  // Create task records with AIP metadata
  const createdTasks: Record<string, unknown>[] = []
  for (const node of taskTree) {
    const matchedType = workerTypes.find(
      (wt: WorkerType) => wt.name === node.worker_type
    )

    const matchedConfig = matchConfigByDisplayName(node.worker_type, workerConfigs)

    const taskId = await insertRow('tasks', {
      goal_id: goalId,
      title: node.title,
      description: node.description,
      worker_type_id: matchedType?.id || null,
      priority: node.priority,
      dependencies: [],
      status: 'pending',
      trace_id: traceCtx.trace_id,
      agent_id: matchedConfig?.agent_id || node.agent_id || null,
      requires_approval: node.requires_approval || false,
      approval_state: node.requires_approval ? 'pending' : 'not_required',
      estimated_budget_usd: node.estimated_budget_usd || null,
    })

    const task = await queryOne('SELECT * FROM tasks WHERE id = ?', [taskId])
    createdTasks.push(task as Record<string, unknown>)
  }

  // Back-fill dependencies (index → UUID)
  for (let i = 0; i < taskTree.length; i++) {
    const node = taskTree[i]
    if (node.dependencies && node.dependencies.length > 0) {
      const depIds = node.dependencies
        .map((depIdx) => createdTasks[depIdx]?.id)
        .filter(Boolean)

      if (depIds.length > 0) {
        await updateRow('tasks', createdTasks[i]!.id as string, { dependencies: depIds })
        createdTasks[i]!.dependencies = depIds
      }
    }
  }

  const enrichedTasks = createdTasks.map((task) => ({
    ...task,
    worker_type: workerTypes.find((wt: WorkerType) => wt.id === task?.worker_type_id) || null,
  }))

  emitTrace(traceCtx, 'decompose_done', {
    goal_id: goalId,
    task_count: taskTree.length,
  })

  return { taskTree, tasks: enrichedTasks }
}

function matchConfigByDisplayName(name: string, configs: AgentConfig[]): AgentConfig | undefined {
  return configs.find((c) => c.presentation.display_name === name)
}
