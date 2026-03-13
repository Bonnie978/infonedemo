import { NextResponse } from 'next/server'
import { query } from '@/lib/db'

// GET /api/cost/summary — 成本汇总统计
export async function GET() {
  try {
    // 总成本
    const allRecords = await query<Record<string, unknown>>(
      'SELECT * FROM cost_records ORDER BY created_at ASC'
    )

    const total_cost_usd = allRecords.reduce((sum, r) => sum + Number(r.cost_usd), 0)
    const total_input_tokens = allRecords.reduce((sum, r) => sum + Number(r.input_tokens), 0)
    const total_output_tokens = allRecords.reduce((sum, r) => sum + Number(r.output_tokens), 0)

    // 按模型统计
    const byModelMap = new Map<string, { cost_usd: number; count: number }>()
    for (const r of allRecords) {
      const model = String(r.model)
      const existing = byModelMap.get(model) || { cost_usd: 0, count: 0 }
      existing.cost_usd += Number(r.cost_usd)
      existing.count += 1
      byModelMap.set(model, existing)
    }
    const by_model = Array.from(byModelMap.entries())
      .map(([model, data]) => ({ model, ...data }))
      .sort((a, b) => b.cost_usd - a.cost_usd)

    // 按员工统计
    const workers = await query<Record<string, unknown>>(
      'SELECT id, name, total_cost_usd, total_tasks_completed FROM workers ORDER BY total_cost_usd DESC LIMIT 10'
    )

    const by_worker = workers.map((w) => ({
      worker_name: w.name,
      cost_usd: Number(w.total_cost_usd),
      tasks_count: Number(w.total_tasks_completed),
    }))

    // 按天统计
    const dailyMap = new Map<string, number>()
    for (const r of allRecords) {
      const date = r.created_at instanceof Date
        ? r.created_at.toISOString().slice(0, 10)
        : String(r.created_at).slice(0, 10)
      dailyMap.set(date, (dailyMap.get(date) || 0) + Number(r.cost_usd))
    }
    const daily = Array.from(dailyMap.entries())
      .map(([date, cost_usd]) => ({ date, cost_usd }))
      .sort((a, b) => a.date.localeCompare(b.date))

    return NextResponse.json({
      total_cost_usd,
      total_input_tokens,
      total_output_tokens,
      by_model,
      by_worker,
      daily,
    })
  } catch {
    return NextResponse.json({ error: '获取成本数据失败' }, { status: 500 })
  }
}
