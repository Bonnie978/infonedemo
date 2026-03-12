import { NextRequest } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'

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
      const supabase = createAdminSupabase()

      // 轮询新日志 (Supabase Realtime 需要客户端直连，SSE 用轮询替代)
      let lastLogId: string | null = null

      const poll = async () => {
        if (isClosed) return

        try {
          let query = supabase
            .from('task_logs')
            .select('*')
            .eq('task_id', taskId)
            .order('created_at', { ascending: true })
            .limit(50)

          if (lastLogId) {
            query = query.gt('id', lastLogId)
          }

          const { data: logs } = await query

          if (logs && logs.length > 0) {
            for (const log of logs) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(log)}\n\n`)
              )
              lastLogId = log.id
            }
          }

          // 检查任务是否已完成
          const { data: task } = await supabase
            .from('tasks')
            .select('status')
            .eq('id', taskId)
            .single()

          if (task && ['completed', 'failed', 'cancelled'].includes(task.status)) {
            controller.enqueue(encoder.encode(`event: done\ndata: ${task.status}\n\n`))
            controller.close()
            isClosed = true
            return
          }

          // 继续轮询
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
