import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { getRouter } from '@/lib/aip/router'
import { insertRow, updateWhere } from '@/lib/db'
import type { AIPMessage } from '@/lib/aip/types'

// POST /api/aip — Central AIP endpoint
// Equivalent to Ants' POST /v1/aip
export async function POST(request: NextRequest) {
  try {
    ensureBootstrapped()

    const msg = (await request.json()) as AIPMessage

    if (!msg.version || !msg.message_id || !msg.from || !msg.to || !msg.action) {
      return NextResponse.json(
        { ok: false, error: 'Invalid AIP message: missing required fields' },
        { status: 400 }
      )
    }

    // Log the AIP message (best effort)
    await insertRow('aip_messages', {
      message_id: msg.message_id,
      version: msg.version,
      from_agent: msg.from,
      to_agent: msg.to,
      action: msg.action,
      intent: msg.intent,
      task_id: msg.task_id,
      trace_id: msg.trace_id,
      correlation_id: msg.correlation_id,
      parent_message_id: msg.parent_message_id,
      payload: msg.payload,
      governance: msg.governance as Record<string, unknown>,
    }).catch(() => { /* best effort */ })

    // Check Accept header for streaming
    const accept = request.headers.get('accept') || ''
    const wantStream = accept.includes('text/event-stream')

    if (wantStream) {
      return handleStreamingResponse(msg)
    }

    // Standard JSON response
    const router = getRouter()
    const ack = await router.send(msg)

    // Update message log with ack (best effort)
    await updateWhere(
      'aip_messages',
      { ack_status: ack.status, ack_error: ack.error },
      'message_id = ?',
      [msg.message_id]
    ).catch(() => {})

    return NextResponse.json(ack, { status: ack.ok ? 200 : 400 })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    )
  }
}

function handleStreamingResponse(msg: AIPMessage): Response {
  const router = getRouter()

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()

      try {
        for await (const event of router.sendStream(msg)) {
          const data = `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`
          controller.enqueue(encoder.encode(data))
        }
      } catch (err) {
        const errorData = `event: error\ndata: ${JSON.stringify({ error: String(err) })}\n\n`
        controller.enqueue(encoder.encode(errorData))
      } finally {
        controller.close()
      }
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
