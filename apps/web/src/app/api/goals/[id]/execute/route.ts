import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { executeGoal } from '@/lib/queen/queen'
import { queryOne } from '@/lib/db'

// POST /api/goals/[id]/execute — Queen 开始执行目标
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: goalId } = await params

  try {
    ensureBootstrapped()

    const goal = await queryOne<{ trace_id: string | null; status: string }>(
      'SELECT trace_id, status FROM goals WHERE id = ?',
      [goalId]
    )

    if (goal?.status === 'approval_required') {
      return NextResponse.json(
        { error: '存在需要审批的任务，请先完成审批' },
        { status: 400 }
      )
    }

    // Async execution via Queen
    executeGoal(goalId, goal?.trace_id || undefined).catch((err) => {
      console.error(`[Queen] 目标 ${goalId} 执行失败:`, err)
    })

    return NextResponse.json({
      success: true,
      message: 'Queen 已开始调度执行',
      trace_id: goal?.trace_id,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '执行失败' },
      { status: 500 }
    )
  }
}
