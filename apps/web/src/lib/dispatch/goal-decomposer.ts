import Anthropic from '@anthropic-ai/sdk'
import { createAdminSupabase } from '@/lib/supabase/server'
import type { TaskTreeNode, WorkerType } from '@/types/database'

const client = new Anthropic()

export async function decomposeGoal(goalId: string, input: string) {
  const supabase = createAdminSupabase()

  // 更新目标状态
  await supabase.from('goals').update({ status: 'decomposing' }).eq('id', goalId)

  // 获取可用员工类型
  const { data: workerTypes } = await supabase.from('worker_types').select('*')

  const workerTypeList = (workerTypes || [])
    .map((wt: WorkerType) => `- ${wt.name} (${wt.avatar}): ${wt.description}; 技能: ${wt.skills.join(', ')}`)
    .join('\n')

  const systemPrompt = `你是一个项目管理大管家。你的任务是将用户的目标分解为可执行的任务树。

可用的员工类型:
${workerTypeList}

请将目标分解为任务列表，每个任务分配给最合适的员工类型。

输出格式要求 (严格 JSON):
{
  "tasks": [
    {
      "title": "任务标题",
      "description": "详细的任务描述，要足够具体以便员工执行",
      "worker_type": "员工类型名称（必须是上面列出的类型之一）",
      "priority": 0,
      "dependencies": []
    }
  ]
}

规则:
1. 每个任务必须明确、可独立执行
2. dependencies 数组填写依赖的任务索引号 (0-based)
3. 控制在 2-6 个任务
4. 优先并行，仅在有数据依赖时才串行
5. 只输出 JSON，不要其他文本`

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: 'user', content: `目标: ${input}` }],
  })

  // 解析响应
  const textBlock = response.content.find((b) => b.type === 'text')
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('大管家未返回有效响应')
  }

  // 提取 JSON
  const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('无法解析任务分解结果')
  }

  const parsed = JSON.parse(jsonMatch[0]) as { tasks: TaskTreeNode[] }
  const taskTree = parsed.tasks

  // 保存任务树快照到目标
  await supabase
    .from('goals')
    .update({ status: 'ready', task_tree: taskTree })
    .eq('id', goalId)

  // 创建任务记录
  const createdTasks: Record<string, unknown>[] = []
  for (const node of taskTree) {
    // 查找匹配的员工类型
    const matchedType = (workerTypes || []).find(
      (wt: WorkerType) => wt.name === node.worker_type
    )

    const { data: task } = await supabase
      .from('tasks')
      .insert({
        goal_id: goalId,
        title: node.title,
        description: node.description,
        worker_type_id: matchedType?.id || null,
        priority: node.priority,
        dependencies: [],  // 稍后填充
        status: 'pending',
      })
      .select('*')
      .single()

    createdTasks.push(task)
  }

  // 回填依赖关系 (索引 -> 实际 UUID)
  for (let i = 0; i < taskTree.length; i++) {
    const node = taskTree[i]
    if (node.dependencies && node.dependencies.length > 0) {
      const depIds = node.dependencies
        .map((depIdx) => createdTasks[depIdx]?.id)
        .filter(Boolean)

      if (depIds.length > 0) {
        await supabase
          .from('tasks')
          .update({ dependencies: depIds })
          .eq('id', createdTasks[i]!.id)

        createdTasks[i]!.dependencies = depIds
      }
    }
  }

  // 用 worker_type 信息丰富返回数据
  const enrichedTasks = createdTasks.map((task) => ({
    ...task,
    worker_type: (workerTypes || []).find((wt: WorkerType) => wt.id === task?.worker_type_id) || null,
  }))

  return { taskTree, tasks: enrichedTasks }
}
