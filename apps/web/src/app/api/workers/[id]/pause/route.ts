import { NextRequest, NextResponse } from 'next/server'
import { getAgentManager } from '@/lib/agent/agent-manager'
import { queryOne, updateRow } from '@/lib/db'

// POST /api/workers/[id]/pause — 暂停员工（中断当前任务）
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: workerId } = await params

  const worker = await queryOne<{ current_task_id: string | null }>(
    'SELECT current_task_id FROM workers WHERE id = ?',
    [workerId]
  )

  if (!worker?.current_task_id) {
    return NextResponse.json({ error: '员工当前没有运行中的任务' }, { status: 404 })
  }

  const manager = getAgentManager()
  await manager.stopAgent(worker.current_task_id)

  await updateRow('workers', workerId, { status: 'paused', current_task_id: null })

  return NextResponse.json({ success: true })
}
