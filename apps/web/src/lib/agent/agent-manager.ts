import { runAgent, type AgentRunConfig, type AgentRunResult } from './agent-runner'
import { createAdminSupabase } from '@/lib/supabase/server'

interface RunningAgent {
  taskId: string
  workerId: string
  goalId: string
  abortController: AbortController
  startedAt: Date
  promise: Promise<AgentRunResult>
}

class AgentManager {
  private runningAgents = new Map<string, RunningAgent>()
  private readonly MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_AGENTS || '5')

  get activeCount(): number {
    return this.runningAgents.size
  }

  get capacity(): number {
    return this.MAX_CONCURRENT - this.runningAgents.size
  }

  isRunning(taskId: string): boolean {
    return this.runningAgents.has(taskId)
  }

  async startAgent(config: AgentRunConfig): Promise<void> {
    if (this.runningAgents.size >= this.MAX_CONCURRENT) {
      throw new Error(`已达到最大并发数 ${this.MAX_CONCURRENT}，请等待其他任务完成`)
    }

    if (this.runningAgents.has(config.taskId)) {
      throw new Error(`任务 ${config.taskId} 已在运行中`)
    }

    const abortController = new AbortController()

    const promise = runAgent(config).finally(() => {
      this.runningAgents.delete(config.taskId)
    })

    this.runningAgents.set(config.taskId, {
      taskId: config.taskId,
      workerId: config.workerId,
      goalId: config.goalId,
      abortController,
      startedAt: new Date(),
      promise,
    })
  }

  async stopAgent(taskId: string): Promise<boolean> {
    const agent = this.runningAgents.get(taskId)
    if (!agent) return false

    agent.abortController.abort()
    this.runningAgents.delete(taskId)

    const supabase = createAdminSupabase()
    await Promise.all([
      supabase
        .from('tasks')
        .update({ status: 'cancelled' })
        .eq('id', taskId),
      supabase
        .from('workers')
        .update({ status: 'idle', current_task_id: null })
        .eq('id', agent.workerId),
      supabase
        .from('task_logs')
        .insert({
          task_id: taskId,
          worker_id: agent.workerId,
          log_type: 'system',
          content: '任务被用户手动中断',
        }),
    ])

    return true
  }

  getRunningTasks(): { taskId: string; workerId: string; startedAt: Date }[] {
    return Array.from(this.runningAgents.values()).map((a) => ({
      taskId: a.taskId,
      workerId: a.workerId,
      startedAt: a.startedAt,
    }))
  }

  async stopAll(): Promise<void> {
    const taskIds = Array.from(this.runningAgents.keys())
    await Promise.all(taskIds.map((id) => this.stopAgent(id)))
  }
}

// 全局单例
let managerInstance: AgentManager | null = null

export function getAgentManager(): AgentManager {
  if (!managerInstance) {
    managerInstance = new AgentManager()
  }
  return managerInstance
}
