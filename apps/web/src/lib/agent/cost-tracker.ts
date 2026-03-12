import { createAdminSupabase } from '@/lib/supabase/server'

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

    const supabase = createAdminSupabase()
    const records = entries.map((e) => ({
      task_id: e.taskId,
      worker_id: e.workerId,
      goal_id: e.goalId,
      model: e.model,
      input_tokens: e.inputTokens,
      output_tokens: e.outputTokens,
      cost_usd: e.costUsd,
    }))

    await supabase.from('cost_records').insert(records)
  }

  async checkAlerts(scope: string, scopeId: string | null, currentCost: number): Promise<{ shouldPause: boolean; shouldTerminate: boolean }> {
    const supabase = createAdminSupabase()
    const query = supabase
      .from('cost_alerts')
      .select('*')
      .eq('is_triggered', false)

    if (scopeId) {
      query.or(`and(scope.eq.${scope},scope_id.eq.${scopeId}),scope.eq.global`)
    } else {
      query.eq('scope', 'global')
    }

    const { data: alerts } = await query

    let shouldPause = false
    let shouldTerminate = false

    for (const alert of alerts || []) {
      if (currentCost >= alert.threshold_usd) {
        // 触发预警
        await supabase
          .from('cost_alerts')
          .update({ is_triggered: true, triggered_at: new Date().toISOString() })
          .eq('id', alert.id)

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
