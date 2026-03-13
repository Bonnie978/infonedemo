import { NextRequest, NextResponse } from 'next/server'
import { queryOne, parseJsonFields } from '@/lib/db'

// GET /api/tasks/[id] — 获取任务详情
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  const task = await queryOne('SELECT * FROM tasks WHERE id = ?', [id])

  if (!task) {
    return NextResponse.json({ error: '任务不存在' }, { status: 404 })
  }

  let workerType = null
  if (task.worker_type_id) {
    workerType = await queryOne('SELECT * FROM worker_types WHERE id = ?', [task.worker_type_id])
    if (workerType) workerType = parseJsonFields(workerType)
  }

  return NextResponse.json({ task: { ...parseJsonFields(task), worker_type: workerType } })
}
