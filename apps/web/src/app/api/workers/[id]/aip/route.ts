import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { getRouter } from '@/lib/aip/router'
import type { AIPMessage } from '@/lib/aip/types'

// POST /api/workers/[id]/aip — Worker-specific AIP endpoint
// Equivalent to Ants worker's POST /aip
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    ensureBootstrapped()

    const { id: workerId } = await params
    const msg = (await request.json()) as AIPMessage

    // Override target to this worker
    msg.to = workerId

    const router = getRouter()

    if (!router.has(workerId)) {
      return NextResponse.json(
        { ok: false, error: `Worker ${workerId} not registered` },
        { status: 404 }
      )
    }

    const ack = await router.send(msg)
    return NextResponse.json(ack, { status: ack.ok ? 200 : 400 })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    )
  }
}
