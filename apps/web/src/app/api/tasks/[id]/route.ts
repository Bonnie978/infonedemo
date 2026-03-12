import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'

// GET /api/tasks/[id] — 获取任务详情
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = createAdminSupabase()

  const { data: task } = await supabase
    .from('tasks')
    .select('*, worker_type:worker_types(*), worker:workers(*)')
    .eq('id', id)
    .single()

  if (!task) {
    return NextResponse.json({ error: '任务不存在' }, { status: 404 })
  }

  return NextResponse.json({ task })
}
