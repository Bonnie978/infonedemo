import { NextRequest, NextResponse } from 'next/server'
import { query, parseJsonFields } from '@/lib/db'

// GET /api/tasks/[id]/logs — 获取任务历史日志
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params

  const logs = await query(
    'SELECT * FROM task_logs WHERE task_id = ? ORDER BY created_at ASC LIMIT 1000',
    [taskId]
  )

  return NextResponse.json({ logs: logs.map(parseJsonFields) })
}
