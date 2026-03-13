import type { AIPAgentCard } from '@/lib/aip/types'
import { allAgentConfigs, type AgentConfig } from '@/configs/agents'
import { query, execute } from '@/lib/db'
import { getConfig } from '@/lib/config'
import { createLogger } from '@/lib/logger'

const log = createLogger('Registry')

// ------ Worker Registry ------
// Manages Agent Cards for all known agents (local + remote).
// Equivalent to Ants' GET /status?scope=colony

interface RegisteredWorkerInstance {
  instance_id: string
  agent_id: string
  status: 'idle' | 'busy' | 'paused' | 'error' | 'offline'
  current_task_id: string | null
  started_at: Date
  total_tasks_completed: number
}

class WorkerRegistry {
  private instances = new Map<string, RegisteredWorkerInstance>()

  buildAgentCard(config: AgentConfig, instance?: RegisteredWorkerInstance): AIPAgentCard {
    return {
      agent_id: config.agent_id,
      role: config.role,
      namespace: config.namespace,
      version: '1.0',
      presentation: config.presentation,
      skills: config.skills,
      engine: config.engine,
      model: config.model,
      supported_versions: ['1.0'],
      status: instance?.status || 'idle',
      current_task_id: instance?.current_task_id || null,
      uptime_ms: instance ? Date.now() - instance.started_at.getTime() : 0,
      total_tasks_completed: instance?.total_tasks_completed || 0,
    }
  }

  getAgentCards(): AIPAgentCard[] {
    return allAgentConfigs.map((config) => {
      const instance = this.findInstance(config.agent_id)
      return this.buildAgentCard(config, instance || undefined)
    })
  }

  getAgentCard(agentId: string): AIPAgentCard | null {
    const config = allAgentConfigs.find((c) => c.agent_id === agentId)
    if (!config) return null
    const instance = this.findInstance(agentId)
    return this.buildAgentCard(config, instance || undefined)
  }

  registerInstance(agentId: string, instanceId: string): void {
    this.instances.set(instanceId, {
      instance_id: instanceId,
      agent_id: agentId,
      status: 'idle',
      current_task_id: null,
      started_at: new Date(),
      total_tasks_completed: 0,
    })
  }

  updateInstanceStatus(instanceId: string, status: RegisteredWorkerInstance['status'], taskId?: string | null): void {
    const instance = this.instances.get(instanceId)
    if (instance) {
      instance.status = status
      instance.current_task_id = taskId ?? instance.current_task_id
    }
  }

  markTaskCompleted(instanceId: string): void {
    const instance = this.instances.get(instanceId)
    if (instance) {
      instance.status = 'idle'
      instance.current_task_id = null
      instance.total_tasks_completed++
    }
  }

  removeInstance(instanceId: string): void {
    this.instances.delete(instanceId)
  }

  getIdleInstances(agentId: string): RegisteredWorkerInstance[] {
    return Array.from(this.instances.values()).filter(
      (i) => i.agent_id === agentId && i.status === 'idle'
    )
  }

  getBusyCount(): number {
    return Array.from(this.instances.values()).filter((i) => i.status === 'busy').length
  }

  getCapacity(): number {
    const max = getConfig().ants.max_concurrent_agents
    return max - this.getBusyCount()
  }

  private findInstance(agentId: string): RegisteredWorkerInstance | null {
    for (const inst of this.instances.values()) {
      if (inst.agent_id === agentId) return inst
    }
    return null
  }

  async syncFromDB(): Promise<void> {
    const workers = await query('SELECT * FROM workers', [])

    const dbIds = new Set<string>()
    for (const w of workers) {
      dbIds.add(w.id as string)
      const existing = this.instances.get(w.id as string)
      if (existing) {
        existing.status = w.status as RegisteredWorkerInstance['status']
        existing.current_task_id = w.current_task_id as string | null
        existing.total_tasks_completed = (w.total_tasks_completed as number) || 0
      } else {
        this.instances.set(w.id as string, {
          instance_id: w.id as string,
          agent_id: w.worker_type_id as string,
          status: w.status as RegisteredWorkerInstance['status'],
          current_task_id: w.current_task_id as string | null,
          started_at: new Date(w.created_at as string),
          total_tasks_completed: (w.total_tasks_completed as number) || 0,
        })
      }
    }

    for (const id of this.instances.keys()) {
      if (!dbIds.has(id)) this.instances.delete(id)
    }
  }

  /**
   * Upsert agent configs into the `worker_types` table so the DB
   * always reflects what configs/agents/index.ts defines.
   * This eliminates config-vs-DB drift (SHORTS S-004).
   */
  async syncConfigToDB(): Promise<void> {
    const configs = allAgentConfigs.filter((c) => c.role !== 'queen')

    for (const c of configs) {
      const row: Record<string, unknown> = {
        id: c.agent_id,
        name: c.presentation.display_name,
        description: c.presentation.tagline || null,
        engine: c.engine,
        model: c.model,
        system_prompt: c.system_prompt,
        skills: c.skills.map((s) => s.name),
        allowed_tools: c.allowed_tools,
        max_turns: c.max_turns,
        cost_limit_usd: c.cost_limit_usd,
        mcp_servers: c.mcp_servers,
        is_builtin: true,
        agent_id: c.agent_id,
        role: c.role,
        namespace: c.namespace,
        presentation: c.presentation as unknown as Record<string, unknown>,
        skills_aip: c.skills as unknown as Record<string, unknown>[],
        supported_versions: ['1.0'],
      }

      try {
        const keys = Object.keys(row)
        const placeholders = keys.map(() => '?').join(', ')
        const updateCols = keys.filter((k) => k !== 'id').map((k) => `\`${k}\` = VALUES(\`${k}\`)`).join(', ')
        const values = keys.map((k) => {
          const v = row[k]
          if (v === null || v === undefined) return null
          if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v)
          return v
        })
        await execute(
          `INSERT INTO \`worker_types\` (${keys.map((k) => `\`${k}\``).join(', ')}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateCols}`,
          values
        )
      } catch (err) {
        log.warn(`Failed to sync ${c.agent_id} to DB`, { error: err instanceof Error ? err.message : String(err) })
      }
    }

    log.info(`Synced ${configs.length} agent configs → worker_types`)
  }
}

let registryInstance: WorkerRegistry | null = null

export function getWorkerRegistry(): WorkerRegistry {
  if (!registryInstance) {
    registryInstance = new WorkerRegistry()
  }
  return registryInstance
}
