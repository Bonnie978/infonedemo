import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'

// GET /api/tasks/[id]/logs — 获取任务历史日志
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params
  const supabase = createAdminSupabase()

  const { data: logs } = await supabase
    .from('task_logs')
    .select('*')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true })
    .limit(1000)

  return NextResponse.json({ logs: logs || [] })
}
