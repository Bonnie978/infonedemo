import { NextRequest, NextResponse } from 'next/server'
import { getAgentManager } from '@/lib/agent/agent-manager'

// POST /api/tasks/[id]/stop — 中断任务
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params
  const manager = getAgentManager()

  const stopped = await manager.stopAgent(taskId)
  if (!stopped) {
    return NextResponse.json({ error: '任务未在运行或已完成' }, { status: 404 })
  }

  return NextResponse.json({ success: true, message: '任务已中断' })
}
