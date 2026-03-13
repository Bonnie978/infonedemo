import { NextRequest, NextResponse } from 'next/server'
import { queryOne, query, parseJsonFields } from '@/lib/db'

// GET /api/goals/[id]/trace — Full trace for a goal: events + AIP messages + logs
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: goalId } = await params

  try {
    const goal = await queryOne(
      'SELECT id, trace_id, original_input, status, created_at FROM goals WHERE id = ?',
      [goalId]
    )

    if (!goal) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
    }

    const traceId = goal.trace_id as string | null

    const [tasks, traceEvents, aipMessages, taskLogs] = await Promise.all([
      query(
        'SELECT id, title, status, agent_id, trace_id, started_at, completed_at, cost_usd, input_tokens, output_tokens FROM tasks WHERE goal_id = ? ORDER BY priority ASC',
        [goalId]
      ),

      traceId
        ? query('SELECT * FROM trace_events WHERE trace_id = ? ORDER BY ts ASC', [traceId])
        : Promise.resolve([]),

      traceId
        ? query('SELECT * FROM aip_messages WHERE trace_id = ? ORDER BY created_at ASC', [traceId])
        : Promise.resolve([]),

      query(
        'SELECT id, task_id, worker_id, log_type, content, trace_id, agent_id, created_at, metadata FROM task_logs WHERE goal_id = ? ORDER BY created_at ASC LIMIT 500',
        [goalId]
      ),
    ])

    // Build unified timeline: merge all event sources into one sorted list
    const timeline: {
      ts: string
      type: 'trace' | 'aip' | 'log'
      event: string
      agent_id: string
      task_id?: string
      detail: Record<string, unknown>
    }[] = []

    for (const e of traceEvents) {
      const parsed = parseJsonFields(e as Record<string, unknown>)
      timeline.push({
        ts: parsed.ts as string,
        type: 'trace',
        event: parsed.event as string,
        agent_id: parsed.agent_id as string,
        task_id: (parsed.data as Record<string, unknown>)?.task_id as string | undefined,
        detail: (parsed.data as Record<string, unknown>) || {},
      })
    }

    for (const m of aipMessages) {
      const parsed = parseJsonFields(m as Record<string, unknown>)
      timeline.push({
        ts: parsed.created_at as string,
        type: 'aip',
        event: parsed.action as string,
        agent_id: parsed.from_agent as string,
        task_id: (parsed.task_id as string) || undefined,
        detail: {
          message_id: parsed.message_id,
          from: parsed.from_agent,
          to: parsed.to_agent,
          intent: parsed.intent,
          ack_status: parsed.ack_status,
        },
      })
    }

    for (const l of taskLogs) {
      const parsed = parseJsonFields(l as Record<string, unknown>)
      if (parsed.log_type === 'system' || parsed.log_type === 'error') {
        timeline.push({
          ts: parsed.created_at as string,
          type: 'log',
          event: parsed.log_type as string,
          agent_id: (parsed.agent_id || parsed.worker_id) as string,
          task_id: parsed.task_id as string,
          detail: { content: parsed.content, log_type: parsed.log_type },
        })
      }
    }

    timeline.sort((a, b) => a.ts.localeCompare(b.ts))

    return NextResponse.json({
      goal,
      tasks,
      trace_id: traceId,
      timeline,
      counts: {
        trace_events: traceEvents.length,
        aip_messages: aipMessages.length,
        task_logs: taskLogs.length,
      },
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load trace' },
      { status: 500 }
    )
  }
}
