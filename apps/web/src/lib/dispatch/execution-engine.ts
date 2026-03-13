import { query, queryOne, updateRow, queryTasksWithType } from '@/lib/db'
import { getAgentManager } from '@/lib/agent/agent-manager'
import { matchWorkerForTask } from './task-matcher'
import { createLogger } from '@/lib/logger'
import type { Task, WorkerType } from '@/types/database'

const log = createLogger('Execution')

/**
 * 执行引擎：按依赖关系拓扑排序，同层并行、跨层串行
 */
export async function executeGoal(goalId: string) {
  const agentManager = getAgentManager()

  // 更新目标状态
  await updateRow('goals', goalId, { status: 'running' })

  // 获取所有任务
  const tasks = await queryTasksWithType('t.goal_id = ?', [goalId])

  if (!tasks || tasks.length === 0) {
    throw new Error('没有可执行的任务')
  }

  // 拓扑排序分层
  const layers = topologicalSort(tasks as Task[])

  // 逐层执行
  for (const layer of layers) {
    // 同层任务并行执行
    const promises = layer.map(async (task) => {
      try {
        // 匹配员工
        const worker = await matchWorkerForTask(task)

        // 获取 worker_type 详情
        const workerType = task.worker_type as unknown as WorkerType

        if (!workerType) {
          throw new Error(`任务 ${task.id} 的员工类型信息缺失`)
        }

        // 启动 Agent
        await agentManager.startAgent({
          taskId: task.id,
          workerId: worker.id,
          goalId,
          workerType,
          taskDescription: `${task.title}\n\n${task.description || ''}`,
        })

        // 等待完成 (通过轮询任务状态)
        await waitForTaskCompletion(task.id)
      } catch (error) {
        log.error(`Task ${task.id} failed`, { error: error instanceof Error ? error.message : String(error) })
        await updateRow('tasks', task.id, {
          status: 'failed',
          error_message: error instanceof Error ? error.message : String(error),
        })
      }
    })

    await Promise.all(promises)

    // 检查是否有失败的任务
    const failedTasks = await query(
      'SELECT id FROM tasks WHERE goal_id = ? AND status = ?',
      [goalId, 'failed']
    )

    if (failedTasks.length > 0) {
      log.warn(`Goal ${goalId} has ${failedTasks.length} failed tasks`)
    }
  }

  // 检查最终状态
  const allTasks = await query<{ status: string; cost_usd?: number; input_tokens?: number; output_tokens?: number }>(
    'SELECT status, cost_usd, input_tokens, output_tokens FROM tasks WHERE goal_id = ?',
    [goalId]
  )

  const allCompleted = allTasks.every((t) => t.status === 'completed')
  const totalCost = allTasks.reduce((sum, t) => sum + (t.cost_usd || 0), 0)
  const totalInputTokens = allTasks.reduce((sum, t) => sum + (t.input_tokens || 0), 0)
  const totalOutputTokens = allTasks.reduce((sum, t) => sum + (t.output_tokens || 0), 0)

  await updateRow('goals', goalId, {
    status: allCompleted ? 'completed' : 'failed',
    total_cost_usd: totalCost,
    total_input_tokens: totalInputTokens,
    total_output_tokens: totalOutputTokens,
  })
}

/**
 * 拓扑排序 — 将任务按依赖关系分层
 */
function topologicalSort(tasks: Task[]): Task[][] {
  const taskMap = new Map(tasks.map((t) => [t.id, t]))
  const inDegree = new Map<string, number>()
  const adjList = new Map<string, string[]>()

  // 初始化
  for (const task of tasks) {
    inDegree.set(task.id, 0)
    adjList.set(task.id, [])
  }

  // 计算入度
  for (const task of tasks) {
    for (const depId of task.dependencies || []) {
      if (taskMap.has(depId)) {
        inDegree.set(task.id, (inDegree.get(task.id) || 0) + 1)
        adjList.get(depId)?.push(task.id)
      }
    }
  }

  // BFS 分层
  const layers: Task[][] = []
  let queue = tasks.filter((t) => (inDegree.get(t.id) || 0) === 0)

  while (queue.length > 0) {
    layers.push(queue)

    const nextQueue: Task[] = []
    for (const task of queue) {
      for (const nextId of adjList.get(task.id) || []) {
        const newDegree = (inDegree.get(nextId) || 1) - 1
        inDegree.set(nextId, newDegree)
        if (newDegree === 0) {
          const nextTask = taskMap.get(nextId)
          if (nextTask) nextQueue.push(nextTask)
        }
      }
    }
    queue = nextQueue
  }

  return layers
}

/**
 * 轮询等待任务完成
 */
async function waitForTaskCompletion(taskId: string, timeoutMs = 300000) {
  const startTime = Date.now()

  while (Date.now() - startTime < timeoutMs) {
    const task = await queryOne<{ status: string }>(
      'SELECT status FROM tasks WHERE id = ?',
      [taskId]
    )

    if (!task) break

    if (['completed', 'failed', 'cancelled'].includes(task.status)) {
      return
    }

    await new Promise((resolve) => setTimeout(resolve, 2000))
  }

  throw new Error(`任务 ${taskId} 执行超时`)
}
