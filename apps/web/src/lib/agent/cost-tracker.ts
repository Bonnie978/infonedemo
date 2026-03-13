import { query, insertRows, updateRow } from '@/lib/db'

export interface CostEntry {
  taskId: string
  workerId: string
  goalId: string
  model: string
  inputTokens: number
  outputTokens: number
  costUsd: number
}

export class CostTracker {
  private pendingEntries: CostEntry[] = []
  private flushTimer: ReturnType<typeof setInterval> | null = null
  private readonly FLUSH_INTERVAL = 500 // ms

  constructor() {
    this.startFlushTimer()
  }

  addEntry(entry: CostEntry) {
    this.pendingEntries.push(entry)
  }

  private startFlushTimer() {
    this.flushTimer = setInterval(() => {
      this.flush()
    }, this.FLUSH_INTERVAL)
  }

  async flush() {
    if (this.pendingEntries.length === 0) return

    const entries = [...this.pendingEntries]
    this.pendingEntries = []

    const records = entries.map((e) => ({
      task_id: e.taskId,
      worker_id: e.workerId,
      goal_id: e.goalId,
      model: e.model,
      input_tokens: e.inputTokens,
      output_tokens: e.outputTokens,
      cost_usd: e.costUsd,
    }))

    await insertRows('cost_records', records)
  }

  async checkAlerts(scope: string, scopeId: string | null, currentCost: number): Promise<{ shouldPause: boolean; shouldTerminate: boolean }> {
    let sql: string
    let params: unknown[]

    if (scopeId) {
      sql = 'SELECT * FROM cost_alerts WHERE is_triggered = false AND ((scope = ? AND scope_id = ?) OR scope = ?)'
      params = [scope, scopeId, 'global']
    } else {
      sql = 'SELECT * FROM cost_alerts WHERE is_triggered = false AND scope = ?'
      params = ['global']
    }

    const alerts = await query(sql, params)

    let shouldPause = false
    let shouldTerminate = false

    for (const alert of alerts) {
      if (currentCost >= (alert.threshold_usd as number)) {
        // 触发预警
        await updateRow('cost_alerts', alert.id as string, {
          is_triggered: true,
          triggered_at: new Date().toISOString(),
        })

        if (alert.action === 'pause') shouldPause = true
        if (alert.action === 'terminate') shouldTerminate = true
      }
    }

    return { shouldPause, shouldTerminate }
  }

  destroy() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer)
      this.flushTimer = null
    }
    this.flush()
  }
}

// 全局单例
let costTrackerInstance: CostTracker | null = null

export function getCostTracker(): CostTracker {
  if (!costTrackerInstance) {
    costTrackerInstance = new CostTracker()
  }
  return costTrackerInstance
}
