import { NextRequest, NextResponse } from 'next/server'
import { executeGoal } from '@/lib/dispatch/execution-engine'

// POST /api/goals/[id]/execute — 确认执行目标
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: goalId } = await params

  try {
    // 异步执行，不阻塞响应
    executeGoal(goalId).catch((err) => {
      console.error(`目标 ${goalId} 执行失败:`, err)
    })

    return NextResponse.json({ success: true, message: '任务已开始执行' })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '执行失败' },
      { status: 500 }
    )
  }
}
