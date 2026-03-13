import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { getWorkerRegistry } from '@/lib/worker/registry'

// GET /api/workers/[id]/status — Worker Agent Card
// Equivalent to Ants worker's GET /status
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    ensureBootstrapped()

    const { id: workerId } = await params
    const registry = getWorkerRegistry()
    const card = registry.getAgentCard(workerId)

    if (!card) {
      return NextResponse.json(
        { error: `Worker ${workerId} not found` },
        { status: 404 }
      )
    }

    return NextResponse.json(card)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    )
  }
}
