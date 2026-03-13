import { NextRequest, NextResponse } from 'next/server'
import { query, parseJsonFields } from '@/lib/db'

// GET /api/traces — Global trace list (recent goals with trace info)
export async function GET(request: NextRequest) {
  try {
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50')

    const goals = await query(
      'SELECT id, original_input, status, trace_id, total_cost_usd, total_input_tokens, total_output_tokens, created_at, updated_at FROM goals WHERE trace_id IS NOT NULL ORDER BY created_at DESC LIMIT ?',
      [limit]
    )

    if (!goals || goals.length === 0) {
      return NextResponse.json({ traces: [] })
    }

    const goalIds = goals.map((g) => g.id)
    const placeholders = goalIds.map(() => '?').join(', ')
    const taskCounts = await query(
      `SELECT goal_id, status FROM tasks WHERE goal_id IN (${placeholders})`,
      goalIds
    )

    const countMap = new Map<string, { total: number; completed: number; failed: number; running: number }>()
    for (const t of taskCounts) {
      const gid = t.goal_id as string
      const existing = countMap.get(gid) || { total: 0, completed: 0, failed: 0, running: 0 }
      existing.total++
      if (t.status === 'completed') existing.completed++
      if (t.status === 'failed') existing.failed++
      if (t.status === 'running' || t.status === 'working') existing.running++
      countMap.set(gid, existing)
    }

    const traces = goals.map((g) => {
      const parsed = parseJsonFields(g as Record<string, unknown>)
      return {
        goal_id: parsed.id,
        trace_id: parsed.trace_id,
        input: parsed.original_input,
        status: parsed.status,
        cost_usd: parsed.total_cost_usd,
        tokens: { input: parsed.total_input_tokens, output: parsed.total_output_tokens },
        tasks: countMap.get(parsed.id as string) || { total: 0, completed: 0, failed: 0, running: 0 },
        created_at: parsed.created_at,
        updated_at: parsed.updated_at,
      }
    })

    return NextResponse.json({ traces })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load traces' },
      { status: 500 }
    )
  }
}
