import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { queenGrantGitLabAccess } from '@/lib/queen/queen'

type AccessLevel = number | 'guest' | 'reporter' | 'developer' | 'maintainer' | 'owner'

export async function POST(request: NextRequest) {
  try {
    ensureBootstrapped()
    const body = await request.json()
    const agentId = body.agent_id as string | undefined
    const accessLevel = (body.access_level ?? 'developer') as AccessLevel

    if (!agentId) {
      return NextResponse.json({ ok: false, error: 'Missing agent_id' }, { status: 400 })
    }

    const granted = await queenGrantGitLabAccess(agentId, accessLevel)
    return NextResponse.json({ ok: true, by: 'queen', ...granted })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
