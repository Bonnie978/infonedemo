import { query, queryOne, insertRow, updateRow, queryTasksWithType } from '@/lib/db'
import { getRouter } from '@/lib/aip/router'
import { buildAssignTask, buildAck } from '@/lib/aip/message'
import { createTrace, childSpan, emitTrace, startTimer, type TraceContext } from '@/lib/aip/trace'
import { buildSchedule } from './scheduler'
import { decomposeGoal } from './decomposer'
import { queenConfig } from '@/configs/agents'
import { createLogger } from '@/lib/logger'
import { grantProjectAccessByAgent, isGitLabEnabled } from '@/lib/integrations/gitlab'
import { getConfig } from '@/lib/config'
import type { AIPAck, AIPMessage, AIPTaskState } from '@/lib/aip/types'
import type { Task, WorkerType } from '@/types/database'

const QUEEN_ID = queenConfig.agent_id
const log = createLogger('Queen')

// ------ Queen Orchestrator ------
// Equivalent to Ants' Queen container.
// Receives user_instruction → decomposes → dispatches via AIP → aggregates.

export async function handleInstruction(
  instruction: string,
  governance?: { authority_weight?: number; requires_approval?: boolean }
): Promise<{ goalId: string; traceId: string }> {
  const traceCtx = createTrace(QUEEN_ID)
  const elapsed = startTimer()

  emitTrace(traceCtx, 'user_instruction', { instruction })

  const goalId = crypto.randomUUID()
  await insertRow('goals', {
    id: goalId,
    original_input: instruction,
    status: 'pending',
    trace_id: traceCtx.trace_id,
    authority_weight: governance?.authority_weight ?? 50,
  })

  return { goalId, traceId: traceCtx.trace_id }
}

export async function executeGoal(goalId: string, traceId?: string): Promise<void> {
  const router = getRouter()

  const traceCtx: TraceContext = traceId
    ? { trace_id: traceId, agent_id: QUEEN_ID, span_id: `span-exec-${goalId}` }
    : createTrace(QUEEN_ID)

  const elapsed = startTimer()

  await updateRow('goals', goalId, { status: 'running' })

  const tasks = await queryTasksWithType('t.goal_id = ?', [goalId])

  if (!tasks || tasks.length === 0) {
    throw new Error('没有可执行的任务')
  }

  // Check governance — tasks requiring approval must be approved first
  const pendingApproval = (tasks as Task[]).filter(
    (t: Task) => t.requires_approval && t.approval_state === 'pending'
  )
  if (pendingApproval.length > 0) {
    await updateRow('goals', goalId, { status: 'approval_required' })
    emitTrace(traceCtx, 'approval_requested', {
      goal_id: goalId,
      tasks: pendingApproval.map((t: Task) => t.id),
    })
    return
  }

  // Build schedule (DAG layers)
  const layers = buildSchedule(tasks as Task[])

  emitTrace(traceCtx, 'delegate', {
    goal_id: goalId,
    layers: layers.length,
    total_tasks: tasks.length,
  })

  // Execute layer by layer
  for (const layer of layers) {
    const promises = layer.tasks.map(async (task) => {
      const workerSpan = childSpan(traceCtx, task.agent_id || 'unknown')

      try {
        // Match or create worker instance
        const worker = await matchOrCreateWorker(task)
        const workerType = task.worker_type as unknown as WorkerType

        if (!workerType) {
          throw new Error(`任务 ${task.id} 的 Worker 类型信息缺失`)
        }

        // Queen has GitLab admin token and proactively grants project access
        // to the target agent before dispatching work.
        const targetAgentId = task.agent_id || (workerType.agent_id as string | undefined)
        if (isGitLabEnabled() && targetAgentId) {
          const defaultLevel = getConfig().gitlab.default_access_level
          await grantProjectAccessByAgent(targetAgentId, defaultLevel)
        }

        // Build AIP assign_task message
        const aipMsg = buildAssignTask(
          QUEEN_ID,
          task.agent_id || workerType.name,
          `${task.title}\n\n${task.description || ''}`,
          {
            taskId: task.id,
            traceId: traceCtx.trace_id,
            payload: {
              goal_id: goalId,
              worker_id: worker.id,
              worker_type: workerType,
              task_description: `${task.title}\n\n${task.description || ''}`,
            },
            governance: {
              authority_weight: task.authority_weight ?? 50,
              requires_approval: false,
              approval_state: 'not_required',
              constraints: task.estimated_budget_usd
                ? [{ type: 'budget', key: 'max_cost_usd', value: task.estimated_budget_usd, description: '任务预算上限' }]
                : [],
            },
          }
        )

        emitTrace(workerSpan, 'assign_task', {
          task_id: task.id,
          worker_id: worker.id,
          agent_id: task.agent_id,
        })

        // Dispatch via AIP router (local or remote)
        if (router.has(aipMsg.to)) {
          await router.send(aipMsg)
        } else {
          // Fallback: direct execution (backward compatible)
          await dispatchLocal(task, worker, goalId, workerType, traceCtx)
        }

        // Wait for completion
        await waitForTaskCompletion(task.id)

        emitTrace(workerSpan, 'run_task_done', {
          task_id: task.id,
          elapsed_ms: elapsed(),
        })
      } catch (error) {
        log.error(`Task ${task.id} failed`, { error: error instanceof Error ? error.message : String(error) })
        emitTrace(workerSpan, 'error', {
          task_id: task.id,
          error: error instanceof Error ? error.message : String(error),
        })
        await updateRow('tasks', task.id, {
          status: 'failed',
          error_message: error instanceof Error ? error.message : String(error),
        })
      }
    })

    await Promise.all(promises)

    // Check for failures
    const failedTasks = await query(
      'SELECT id FROM tasks WHERE goal_id = ? AND status = ?',
      [goalId, 'failed']
    )

    if (failedTasks.length > 0) {
      log.warn(`Goal ${goalId} has ${failedTasks.length} failed tasks`)
    }
  }

  // Aggregate results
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

  emitTrace(traceCtx, 'run_task_done', {
    goal_id: goalId,
    status: allCompleted ? 'completed' : 'failed',
    total_cost_usd: totalCost,
    elapsed_ms: elapsed(),
  })
}

export async function queenGrantGitLabAccess(
  agentId: string,
  accessLevel: number | 'guest' | 'reporter' | 'developer' | 'maintainer' | 'owner'
): Promise<{ agent_id: string; username: string; access_level: number; project_id: number }> {
  log.info('Queen granting GitLab access', { agent_id: agentId, access_level: accessLevel })
  return await grantProjectAccessByAgent(agentId, accessLevel)
}

// ------ AIP Message Handler (Queen receives messages) ------

export async function queenAIPHandler(msg: AIPMessage): Promise<AIPAck> {
  switch (msg.action) {
    case 'user_instruction': {
      const { goalId, traceId } = await handleInstruction(msg.intent, msg.governance)
      return buildAck(msg, 'received', goalId)
    }

    case 'report_result': {
      // Worker reports back
      const taskId = msg.task_id
      if (taskId) {
        emitTrace(
          { trace_id: msg.trace_id || '', agent_id: QUEEN_ID, span_id: 'queen-receive' },
          'run_task_done',
          { task_id: taskId, from: msg.from, payload: msg.payload }
        )
      }
      return buildAck(msg, 'received')
    }

    case 'request_input': {
      // Worker needs input — escalate to user
      const taskId = msg.task_id
      if (taskId) {
        await updateRow('tasks', taskId, { status: 'input_required' })
      }
      return buildAck(msg, 'received')
    }

    case 'query_status': {
      return buildAck(msg, 'received')
    }

    default:
      return buildAck(msg, 'rejected', undefined, `Queen does not handle action: ${msg.action}`)
  }
}

// ------ Helpers ------

async function matchOrCreateWorker(task: Task): Promise<{ id: string }> {
  if (!task.worker_type_id) {
    throw new Error(`任务 ${task.id} 没有指定 Worker 类型`)
  }

  const idleWorkers = await query(
    'SELECT * FROM workers WHERE worker_type_id = ? AND status = ? LIMIT 1',
    [task.worker_type_id, 'idle']
  )

  if (idleWorkers.length > 0) {
    return idleWorkers[0] as { id: string }
  }

  const workerType = await queryOne(
    'SELECT * FROM worker_types WHERE id = ?',
    [task.worker_type_id]
  )

  if (!workerType) {
    throw new Error(`Worker 类型 ${task.worker_type_id} 不存在`)
  }

  const newWorkerId = await insertRow('workers', {
    worker_type_id: workerType.id,
    name: `${workerType.name} #${Date.now().toString(36).slice(-4)}`,
    status: 'idle',
  })

  const newWorker = await queryOne('SELECT * FROM workers WHERE id = ?', [newWorkerId])
  if (!newWorker) {
    throw new Error('创建 Worker 实例失败')
  }

  return newWorker as { id: string }
}

async function dispatchLocal(
  task: Task,
  worker: { id: string },
  goalId: string,
  workerType: WorkerType,
  traceCtx: TraceContext
) {
  const { getAgentManager } = await import('@/lib/agent/agent-manager')
  const agentManager = getAgentManager()

  await agentManager.startAgent({
    taskId: task.id,
    workerId: worker.id,
    goalId,
    workerType,
    taskDescription: `${task.title}\n\n${task.description || ''}`,
  })
}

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

    // input_required: wait but don't timeout
    if (task.status === 'input_required') {
      await new Promise((resolve) => setTimeout(resolve, 5000))
      continue
    }

    await new Promise((resolve) => setTimeout(resolve, 2000))
  }

  throw new Error(`任务 ${taskId} 执行超时`)
}
