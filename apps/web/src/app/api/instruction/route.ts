import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { handleInstruction } from '@/lib/queen/queen'
import { createLogger } from '@/lib/logger'

const log = createLogger('API:Instruction')

export async function POST(request: NextRequest) {
  try {
    ensureBootstrapped()

    const body = await request.json()
    const instruction = body.instruction || body.intent || body.input

    if (!instruction || typeof instruction !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'Missing instruction field' },
        { status: 400 }
      )
    }

    log.info('Received instruction', { length: instruction.length, preview: instruction.slice(0, 80) })

    const governance = body.governance as {
      authority_weight?: number
      requires_approval?: boolean
    } | undefined

    const { goalId, traceId } = await handleInstruction(instruction, governance)

    log.info('Goal created', { goalId, traceId })

    return NextResponse.json({
      ok: true,
      goal_id: goalId,
      trace_id: traceId,
      message: '指令已接收，Queen 将分解并调度执行',
    })
  } catch (error) {
    log.error('Instruction failed', { error: error instanceof Error ? error.message : String(error) })
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    )
  }
}
