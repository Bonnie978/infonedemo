import { NextRequest, NextResponse } from 'next/server'
import { queryOne, query, updateRow, insertRow, updateWhere } from '@/lib/db'

// POST /api/tasks/[id]/approve — Governance: approve or deny a task
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: taskId } = await params
    const body = await request.json()
    const { action, reason, approved_by } = body as {
      action: 'approve' | 'deny'
      reason?: string
      approved_by?: string
    }

    if (!action || !['approve', 'deny'].includes(action)) {
      return NextResponse.json(
        { ok: false, error: 'action must be "approve" or "deny"' },
        { status: 400 }
      )
    }

    const newState = action === 'approve' ? 'approved' : 'denied'

    await updateRow('tasks', taskId, {
      approval_state: newState,
      approved_by: approved_by || 'admin',
    })

    await insertRow('approval_records', {
      task_id: taskId,
      requested_by: 'queen',
      approved_by: approved_by || 'admin',
      state: newState,
      reason: reason || null,
    })

    // If approved, check if all tasks for the goal are now approved → resume execution
    if (action === 'approve') {
      const task = await queryOne<{ goal_id: string }>(
        'SELECT goal_id FROM tasks WHERE id = ?',
        [taskId]
      )

      if (task?.goal_id) {
        const pendingTasks = await query(
          'SELECT id FROM tasks WHERE goal_id = ? AND requires_approval = true AND approval_state = ?',
          [task.goal_id, 'pending']
        )

        if (!pendingTasks || pendingTasks.length === 0) {
          await updateWhere(
            'goals',
            { status: 'ready' },
            'id = ? AND status = ?',
            [task.goal_id, 'approval_required']
          )
        }
      }
    }

    return NextResponse.json({ ok: true, task_id: taskId, approval_state: newState })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    )
  }
}
