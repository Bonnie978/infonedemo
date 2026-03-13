import { NextRequest, NextResponse } from 'next/server'
import { queryOne, query, parseJsonFields } from '@/lib/db'

// GET /api/goals/[id] — Goal detail with tasks
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: goalId } = await params

  try {
    const [goal, tasks] = await Promise.all([
      queryOne('SELECT * FROM goals WHERE id = ?', [goalId]),
      query('SELECT * FROM tasks WHERE goal_id = ? ORDER BY priority ASC, created_at ASC', [goalId]),
    ])

    if (!goal) {
      return NextResponse.json(
        { error: '目标不存在' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      goal: parseJsonFields(goal),
      tasks: tasks.map(parseJsonFields),
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '获取目标详情失败' },
      { status: 500 }
    )
  }
}
