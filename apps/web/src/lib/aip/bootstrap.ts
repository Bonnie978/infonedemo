import { getRouter } from './router'
import { queenAIPHandler } from '@/lib/queen/queen'
import { createWorkerHandler, createWorkerStreamHandler } from '@/lib/worker/worker-runtime'
import { getWorkerRegistry } from '@/lib/worker/registry'
import { workerConfigs, queenConfig } from '@/configs/agents'
import { getConfig } from '@/lib/config'
import { buildAck } from './message'
import { createLogger } from '@/lib/logger'
import { provisionGitLabForAllAgents } from '@/lib/integrations/gitlab'
import type { AIPAck, AIPMessage } from './types'

const log = createLogger('AIP:Bootstrap')

let bootstrapped = false

export function bootstrapAIP(): void {
  if (bootstrapped) return
  bootstrapped = true

  const router = getRouter()
  const cfg = getConfig()

  router.register({
    agent_id: queenConfig.agent_id,
    handler: queenAIPHandler,
  })

  if (cfg.ants.docker_mode) {
    for (const config of workerConfigs) {
      const url = cfg.ants.worker_urls[config.agent_id] || `http://${config.agent_id}:8000`

      router.register({
        agent_id: config.agent_id,
        handler: createRemoteHandler(url),
        remote_url: url,
      })
    }

    log.info(`Docker mode: queen + ${workerConfigs.length} remote workers`, {
      workers: workerConfigs.map((c) => ({ id: c.agent_id, url: cfg.ants.worker_urls[c.agent_id] || `http://${c.agent_id}:8000` })),
    })
  } else {
    for (const config of workerConfigs) {
      router.register({
        agent_id: config.agent_id,
        handler: createWorkerHandler(config.agent_id),
        stream_handler: createWorkerStreamHandler(config.agent_id),
      })
    }

    log.info(`Local mode: queen + ${workerConfigs.length} in-process workers`, {
      workers: workerConfigs.map((c) => c.agent_id),
    })
  }

  getWorkerRegistry().syncConfigToDB().catch((err: unknown) => {
    log.warn('Config → DB sync failed (non-fatal)', { error: String(err) })
  })

  provisionGitLabForAllAgents()
    .then((res) => {
      if (res.skipped) {
        log.info('GitLab provisioning skipped (disabled or missing token)')
      } else {
        log.info('GitLab provisioning complete', { provisioned: res.provisioned, total: res.total })
      }
    })
    .catch((err: unknown) => {
      log.warn('GitLab provisioning failed (non-fatal)', { error: String(err) })
    })
}

export function ensureBootstrapped(): void {
  if (!bootstrapped) {
    bootstrapAIP()
  }
}

// ------ Remote Handler ------

function createRemoteHandler(baseUrl: string): (msg: AIPMessage) => Promise<AIPAck> {
  return async (msg: AIPMessage): Promise<AIPAck> => {
    try {
      const response = await fetch(`${baseUrl}/aip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(msg),
        signal: AbortSignal.timeout(30_000),
      })

      if (!response.ok) {
        return buildAck(msg, 'rejected', undefined, `HTTP ${response.status} from ${baseUrl}`)
      }

      return (await response.json()) as AIPAck
    } catch (err) {
      return buildAck(msg, 'rejected', undefined, `Remote send to ${baseUrl} failed: ${err}`)
    }
  }
}
