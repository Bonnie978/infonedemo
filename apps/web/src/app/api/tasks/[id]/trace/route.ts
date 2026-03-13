import { NextRequest, NextResponse } from 'next/server'
import { queryOne, query, parseJsonFields } from '@/lib/db'

// GET /api/tasks/[id]/trace — Full trace for a single task
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params

  try {
    const task = await queryOne('SELECT * FROM tasks WHERE id = ?', [taskId])

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 })
    }

    const parsedTask = parseJsonFields(task)

    const [logs, aipMessages] = await Promise.all([
      query(
        'SELECT * FROM task_logs WHERE task_id = ? ORDER BY created_at ASC',
        [taskId]
      ),

      parsedTask.trace_id
        ? query(
            'SELECT * FROM aip_messages WHERE task_id = ? ORDER BY created_at ASC',
            [taskId]
          )
        : Promise.resolve([]),
    ])

    // Build per-task timeline
    const timeline: {
      ts: string
      type: 'aip' | 'log'
      event: string
      agent_id: string
      detail: Record<string, unknown>
    }[] = []

    for (const l of logs) {
      const parsed = parseJsonFields(l as Record<string, unknown>)
      timeline.push({
        ts: parsed.created_at as string,
        type: 'log',
        event: parsed.log_type as string,
        agent_id: (parsed.agent_id || parsed.worker_id) as string,
        detail: {
          content: parsed.content,
          log_type: parsed.log_type,
          metadata: parsed.metadata,
        },
      })
    }

    for (const m of aipMessages) {
      const parsed = parseJsonFields(m as Record<string, unknown>)
      timeline.push({
        ts: parsed.created_at as string,
        type: 'aip',
        event: parsed.action as string,
        agent_id: parsed.from_agent as string,
        detail: {
          message_id: parsed.message_id,
          from: parsed.from_agent,
          to: parsed.to_agent,
          intent: parsed.intent,
          ack_status: parsed.ack_status,
        },
      })
    }

    timeline.sort((a, b) => a.ts.localeCompare(b.ts))

    return NextResponse.json({ task: parsedTask, timeline })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load task trace' },
      { status: 500 }
    )
  }
}
