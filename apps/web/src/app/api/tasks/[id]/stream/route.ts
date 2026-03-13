import { NextRequest } from 'next/server'
import { query, queryOne } from '@/lib/db'

// GET /api/tasks/[id]/stream — SSE 实时日志流
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params

  const encoder = new TextEncoder()
  let isClosed = false

  const stream = new ReadableStream({
    async start(controller) {
      let lastLogId: string | null = null

      const poll = async () => {
        if (isClosed) return

        try {
          const sql = lastLogId
            ? 'SELECT * FROM task_logs WHERE task_id = ? AND id > ? ORDER BY created_at ASC LIMIT 50'
            : 'SELECT * FROM task_logs WHERE task_id = ? ORDER BY created_at ASC LIMIT 50'
          const params = lastLogId ? [taskId, lastLogId] : [taskId]

          const logs = await query(sql, params)

          if (logs && logs.length > 0) {
            for (const log of logs) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(log)}\n\n`)
              )
              lastLogId = log.id as string
            }
          }

          const task = await queryOne<{ status: string }>(
            'SELECT status FROM tasks WHERE id = ?',
            [taskId]
          )

          if (task && ['completed', 'failed', 'cancelled'].includes(task.status)) {
            controller.enqueue(encoder.encode(`event: done\ndata: ${task.status}\n\n`))
            controller.close()
            isClosed = true
            return
          }

          setTimeout(poll, 1000)
        } catch {
          if (!isClosed) {
            controller.close()
            isClosed = true
          }
        }
      }

      poll()
    },
    cancel() {
      isClosed = true
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
