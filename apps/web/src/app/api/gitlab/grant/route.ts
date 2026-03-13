import { NextRequest, NextResponse } from 'next/server'
import { grantProjectAccessByAgent } from '@/lib/integrations/gitlab'
import { createLogger } from '@/lib/logger'

const log = createLogger('API:GitLab:Grant')

type AccessLevel = number | 'guest' | 'reporter' | 'developer' | 'maintainer' | 'owner'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const agentId = body.agent_id as string | undefined
    const accessLevel = (body.access_level ?? 'developer') as AccessLevel

    if (!agentId) {
      return NextResponse.json({ ok: false, error: 'Missing agent_id' }, { status: 400 })
    }

    const result = await grantProjectAccessByAgent(agentId, accessLevel)

    log.info('GitLab access granted', { agent_id: agentId, access_level: result.access_level })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    log.error('Grant failed', { error: message })
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
