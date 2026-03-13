// Agent topology configuration — ants-style config-folder driven.
// Add/remove agents by editing `configs/agents/*.yaml`.

import type { AIPSkill, AIPPresentation } from '@/lib/aip/types'
import { getConfig } from '@/lib/config'
import { resolveSkills } from '@/configs/skills'
import { resolveAllowedTools } from '@/configs/tools'
import YAML from 'yaml'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'

type AgentEngine = 'deepseek' | 'claude-code'

export interface AgentConfig {
  agent_id: string
  role: string
  namespace: string
  engine: AgentEngine
  model: string
  system_prompt: string
  presentation: AIPPresentation
  skills: AIPSkill[]
  max_turns: number
  cost_limit_usd: number
  allowed_tools: string[]
  mcp_servers: Record<string, unknown>[]
}

interface AgentRawConfig {
  agent_id: string
  role: string
  namespace: string
  engine: AgentEngine
  model?: string
  system_prompt: string
  presentation: AIPPresentation
  skill_ids: string[]
  max_turns: number
  cost_limit_usd: number
  allowed_tool_ids?: string[]
  mcp_servers?: Record<string, unknown>[]
}

function defaultModelByEngine(engine: AgentEngine): string {
  const llm = getConfig().llm
  return engine === 'deepseek' ? llm.deepseek.model : llm.anthropic.model
}

function materializeAgent(raw: AgentRawConfig): AgentConfig {
  return {
    agent_id: raw.agent_id,
    role: raw.role,
    namespace: raw.namespace,
    engine: raw.engine,
    model: raw.model || defaultModelByEngine(raw.engine),
    system_prompt: raw.system_prompt,
    presentation: raw.presentation,
    skills: resolveSkills(raw.skill_ids),
    max_turns: raw.max_turns,
    cost_limit_usd: raw.cost_limit_usd,
    allowed_tools: resolveAllowedTools(raw.allowed_tool_ids ?? []),
    mcp_servers: raw.mcp_servers ?? [],
  }
}

function loadYamlAgentConfigs(): AgentRawConfig[] {
  const cwd = process.cwd()
  const candidates = [
    resolve(cwd, 'src/configs/agents'),
    resolve(cwd, 'apps/web/src/configs/agents'),
    resolve(cwd, '../apps/web/src/configs/agents'),
  ]

  let dir: string | null = null
  for (const p of candidates) {
    try {
      const files = readdirSync(p)
      if (files.some((f) => f.endsWith('.yaml') || f.endsWith('.yml'))) {
        dir = p
        break
      }
    } catch {
      // Try next candidate.
    }
  }

  if (!dir) {
    throw new Error('No agent yaml config directory found')
  }

  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort()

  if (files.length === 0) {
    throw new Error(`No *.yaml files found under ${dir}`)
  }

  return files.map((filename) => {
    const full = join(dir as string, filename)
    const raw = readFileSync(full, 'utf-8')
    return YAML.parse(raw) as AgentRawConfig
  })
}

const RAW_AGENT_CONFIGS = loadYamlAgentConfigs()
export const allAgentConfigs: AgentConfig[] = RAW_AGENT_CONFIGS.map(materializeAgent)

const queen = allAgentConfigs.find((c) => c.role === 'queen')
if (!queen) {
  throw new Error('Queen agent config not found in configs/agents/*.yaml')
}
export const queenConfig: AgentConfig = queen
export const workerConfigs: AgentConfig[] = allAgentConfigs.filter((c) => c.role !== 'queen')

export function getAgentConfig(agentId: string): AgentConfig | undefined {
  return allAgentConfigs.find((c) => c.agent_id === agentId)
}

export function getWorkerConfigs(): AgentConfig[] {
  return workerConfigs
}
