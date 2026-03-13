import type { AIPAck, AIPMessage, AIPSSEEvent } from './types'
import { buildAck } from './message'

// ------ AIP Router ------
// Routes AIP messages to the correct handler (local or remote).
// In Ants, this would be HTTP POST between containers.
// Here we keep local dispatch but maintain the protocol boundary.

export type AIPHandler = (msg: AIPMessage) => Promise<AIPAck>
export type AIPStreamHandler = (msg: AIPMessage) => AsyncGenerator<AIPSSEEvent>

interface RegisteredAgent {
  agent_id: string
  handler: AIPHandler
  stream_handler?: AIPStreamHandler
  remote_url?: string // if set, use HTTP instead of local dispatch
}

class AIPRouter {
  private agents = new Map<string, RegisteredAgent>()

  register(agent: RegisteredAgent): void {
    this.agents.set(agent.agent_id, agent)
  }

  unregister(agentId: string): void {
    this.agents.delete(agentId)
  }

  has(agentId: string): boolean {
    return this.agents.has(agentId)
  }

  list(): string[] {
    return Array.from(this.agents.keys())
  }

  async send(msg: AIPMessage): Promise<AIPAck> {
    const target = this.agents.get(msg.to)

    if (!target) {
      return buildAck(msg, 'rejected', undefined, `Agent "${msg.to}" not found in router`)
    }

    if (target.remote_url) {
      return this.sendRemote(target.remote_url, msg)
    }

    return target.handler(msg)
  }

  async *sendStream(msg: AIPMessage): AsyncGenerator<AIPSSEEvent> {
    const target = this.agents.get(msg.to)

    if (!target?.stream_handler) {
      yield { event: 'error', data: { error: `Agent "${msg.to}" does not support streaming` } }
      return
    }

    yield* target.stream_handler(msg)
  }

  async broadcast(msg: AIPMessage, targets: string[]): Promise<Map<string, AIPAck>> {
    const results = new Map<string, AIPAck>()
    const promises = targets.map(async (agentId) => {
      const targetMsg = { ...msg, to: agentId }
      const ack = await this.send(targetMsg)
      results.set(agentId, ack)
    })
    await Promise.all(promises)
    return results
  }

  private async sendRemote(url: string, msg: AIPMessage): Promise<AIPAck> {
    const controller = new AbortController()
    const AIP_SEND_TIMEOUT = 30000
    const timeout = setTimeout(() => controller.abort(), AIP_SEND_TIMEOUT)

    try {
      const response = await fetch(`${url}/v1/aip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(msg),
        signal: controller.signal,
      })

      if (!response.ok) {
        return buildAck(msg, 'rejected', undefined, `HTTP ${response.status}`)
      }

      return (await response.json()) as AIPAck
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      return buildAck(msg, 'rejected', undefined, `Remote send failed: ${error}`)
    } finally {
      clearTimeout(timeout)
    }
  }
}

// Global singleton
let routerInstance: AIPRouter | null = null

export function getRouter(): AIPRouter {
  if (!routerInstance) {
    routerInstance = new AIPRouter()
  }
  return routerInstance
}
