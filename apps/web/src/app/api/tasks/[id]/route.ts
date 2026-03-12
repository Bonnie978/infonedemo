import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'

// GET /api/tasks/[id] — 获取任务详情
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = createAdminSupabase()

  const { data: task, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !task) {
    return NextResponse.json({ error: '任务不存在' }, { status: 404 })
  }

  // 分别查询关联数据
  let workerType = null
  if (task.worker_type_id) {
    const { data } = await supabase
      .from('worker_types')
      .select('*')
      .eq('id', task.worker_type_id)
      .single()
    workerType = data
  }

  return NextResponse.json({ task: { ...task, worker_type: workerType } })
}
