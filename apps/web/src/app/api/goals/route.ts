import { NextRequest, NextResponse } from 'next/server'
import { query, queryOne, insertRow, parseJsonFields } from '@/lib/db'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { createTrace } from '@/lib/aip/trace'
import { decomposeGoal } from '@/lib/queen/decomposer'

// POST /api/goals — 创建目标并通过 Queen 分解任务
export async function POST(request: NextRequest) {
  try {
    ensureBootstrapped()

    const { input } = await request.json()

    if (!input || typeof input !== 'string') {
      return NextResponse.json({ error: '请输入目标描述' }, { status: 400 })
    }

    const traceCtx = createTrace('queen')

    const goalId = crypto.randomUUID()
    await insertRow('goals', {
      id: goalId,
      original_input: input,
      status: 'pending',
      trace_id: traceCtx.trace_id,
      authority_weight: 50,
    })

    const goal = await queryOne('SELECT * FROM goals WHERE id = ?', [goalId])
    if (!goal) {
      return NextResponse.json({ error: '创建目标失败' }, { status: 500 })
    }

    // Queen 分解
    const { tasks } = await decomposeGoal(goal.id, input, traceCtx)

    const updatedGoal = await queryOne('SELECT * FROM goals WHERE id = ?', [goalId])

    return NextResponse.json({
      goal: updatedGoal ? parseJsonFields(updatedGoal) : null,
      tasks,
      trace_id: traceCtx.trace_id,
    })
  } catch (err) {
    console.error('目标创建失败:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '目标创建失败' },
      { status: 500 }
    )
  }
}

// GET /api/goals — 获取目标列表
export async function GET() {
  try {
    const goals = await query('SELECT * FROM goals ORDER BY created_at DESC LIMIT 50')

    return NextResponse.json({ goals: goals.map(parseJsonFields) })
  } catch {
    return NextResponse.json({ error: '获取目标失败' }, { status: 500 })
  }
}
