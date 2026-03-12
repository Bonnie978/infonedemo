import { NextRequest, NextResponse } from 'next/server'
import { getAgentManager } from '@/lib/agent/agent-manager'
import { createAdminSupabase } from '@/lib/supabase/server'

// POST /api/workers/[id]/pause — 暂停员工（中断当前任务）
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: workerId } = await params
  const supabase = createAdminSupabase()

  // 查询当前任务
  const { data: worker } = await supabase
    .from('workers')
    .select('current_task_id')
    .eq('id', workerId)
    .single()

  if (!worker?.current_task_id) {
    return NextResponse.json({ error: '员工当前没有运行中的任务' }, { status: 404 })
  }

  const manager = getAgentManager()
  await manager.stopAgent(worker.current_task_id)

  await supabase
    .from('workers')
    .update({ status: 'paused', current_task_id: null })
    .eq('id', workerId)

  return NextResponse.json({ success: true })
}
