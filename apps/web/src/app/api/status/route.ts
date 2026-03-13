import { NextRequest, NextResponse } from 'next/server'
import { ensureBootstrapped } from '@/lib/aip/bootstrap'
import { getWorkerRegistry } from '@/lib/worker/registry'
import { queenConfig, workerConfigs } from '@/configs/agents'
import { getConfig } from '@/lib/config'
import type { AIPColonyStatus, StatusScope } from '@/lib/aip/types'

// GET /api/status — Colony status endpoint
// Equivalent to Ants' GET /status?scope=colony|self|subtree
export async function GET(request: NextRequest) {
  try {
    ensureBootstrapped()

    const scope = (request.nextUrl.searchParams.get('scope') || 'colony') as StatusScope
    const registry = getWorkerRegistry()

    if (scope === 'self') {
      const queenCard = registry.buildAgentCard(queenConfig)
      return NextResponse.json(queenCard)
    }

    // Colony status
    const workerCards = workerConfigs.map((config) => {
      return registry.buildAgentCard(config)
    })

    const queenCard = registry.buildAgentCard(queenConfig)

    const status: AIPColonyStatus = {
      queen: queenCard,
      workers: workerCards,
      active_tasks: registry.getBusyCount(),
      total_capacity: getConfig().ants.max_concurrent_agents,
      available_capacity: registry.getCapacity(),
      topology: [
        {
          agent_id: queenConfig.agent_id,
          role: 'queen',
          children: workerConfigs.map((c) => ({
            agent_id: c.agent_id,
            role: c.role,
            children: [],
          })),
        },
      ],
    }

    return NextResponse.json(status)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    )
  }
}
