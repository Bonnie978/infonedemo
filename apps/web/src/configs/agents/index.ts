// Agent topology configuration — inspired by Ants configs/agents/*.yaml
// Configuration-driven: add/remove agents by editing this file.

import type { AIPSkill, AIPPresentation } from '@/lib/aip/types'
import { getConfig } from '@/lib/config'

const llm = getConfig().llm

export interface AgentConfig {
  agent_id: string
  role: string
  namespace: string
  engine: 'deepseek' | 'claude-code'
  model: string
  system_prompt: string
  presentation: AIPPresentation
  skills: AIPSkill[]
  max_turns: number
  cost_limit_usd: number
  allowed_tools: string[]
  mcp_servers: Record<string, unknown>[]
}

// ------ Queen ------

export const queenConfig: AgentConfig = {
  agent_id: 'queen',
  role: 'queen',
  namespace: 'infone',
  engine: 'deepseek',
  model: llm.deepseek.model,
  system_prompt: `你是一个项目管理大管家（Queen）。你的职责是：
1. 理解用户目标，分解为可执行的子任务
2. 根据 Worker 能力分配任务
3. 协调多 Worker 并行执行
4. 汇总结果并报告

你不直接执行任务，而是通过 AIP 协议将任务分配给 Worker。`,
  presentation: {
    display_name: '大管家 Queen',
    tagline: '目标分解与任务编排',
    icon_url: '/queen.svg',
    color: '#F59E0B',
    locale: 'zh-CN',
    categories: ['orchestration', 'management'],
    provider: { name: 'Infone' },
  },
  skills: [
    {
      id: 'goal-decomposition',
      name: '目标分解',
      description: '将高层目标分解为可执行的子任务 DAG',
      tags: ['planning', 'decomposition'],
      input_modes: ['text/plain'],
      output_modes: ['application/json'],
    },
    {
      id: 'task-scheduling',
      name: '任务调度',
      description: '拓扑排序 + 并行调度',
      tags: ['scheduling', 'dag'],
      input_modes: ['application/json'],
      output_modes: ['application/json'],
    },
    {
      id: 'result-aggregation',
      name: '结果汇总',
      description: '汇总所有 Worker 产出，生成最终报告',
      tags: ['aggregation', 'reporting'],
      input_modes: ['application/json'],
      output_modes: ['text/markdown'],
    },
  ],
  max_turns: 3,
  cost_limit_usd: 1.0,
  allowed_tools: [],
  mcp_servers: [],
}

// ------ Worker Agents ------

export const workerConfigs: AgentConfig[] = [
  {
    agent_id: 'worker-assistant',
    role: 'assistant',
    namespace: 'infone',
    engine: 'deepseek',
    model: llm.deepseek.model,
    system_prompt: `你是一个通用 AI 助手。你擅长：信息搜集、数据分析、文案撰写、翻译润色。
请认真分析任务需求，给出高质量的输出。输出中如有事实数据请注明来源。`,
    presentation: {
      display_name: '通用助手',
      tagline: '全能型 AI 工作者',
      icon_url: '/assistant.svg',
      color: '#3B82F6',
      locale: 'zh-CN',
      categories: ['general', 'analysis'],
    },
    skills: [
      {
        id: 'general-analysis',
        name: '通用分析',
        description: '信息搜集、数据分析、综合研判',
        tags: ['analysis', 'research'],
        input_modes: ['text/plain'],
        output_modes: ['text/markdown'],
      },
      {
        id: 'copywriting',
        name: '文案撰写',
        description: '各类文案、邮件、翻译',
        tags: ['writing', 'translation'],
        input_modes: ['text/plain'],
        output_modes: ['text/markdown'],
      },
    ],
    max_turns: 3,
    cost_limit_usd: 0.5,
    allowed_tools: [],
    mcp_servers: [],
  },
  {
    agent_id: 'worker-researcher',
    role: 'researcher',
    namespace: 'infone',
    engine: 'claude-code',
    model: llm.anthropic.model,
    system_prompt: `你是一个高级研究员。你的专长是深度研究、报告撰写和数据挖掘。
你擅长使用工具进行网络搜索、数据获取和分析。
输出要求：有理有据、结构清晰、数据翔实。`,
    presentation: {
      display_name: '研究员',
      tagline: '深度研究与数据分析',
      icon_url: '/researcher.svg',
      color: '#8B5CF6',
      locale: 'zh-CN',
      categories: ['research', 'analysis'],
    },
    skills: [
      {
        id: 'deep-research',
        name: '深度研究',
        description: '针对特定主题进行多维度深度调研',
        tags: ['research', 'investigation'],
        input_modes: ['text/plain'],
        output_modes: ['text/markdown', 'application/json'],
      },
      {
        id: 'data-mining',
        name: '数据挖掘',
        description: '从多种数据源中提取和分析信息',
        tags: ['data', 'mining'],
        input_modes: ['text/plain', 'application/json'],
        output_modes: ['application/json', 'text/csv'],
      },
    ],
    max_turns: 50,
    cost_limit_usd: 5.0,
    allowed_tools: ['web_search', 'read_file', 'write_file'],
    mcp_servers: [],
  },
  {
    agent_id: 'worker-writer',
    role: 'writer',
    namespace: 'infone',
    engine: 'claude-code',
    model: llm.anthropic.model,
    system_prompt: `你是一个专业文档写手。你的专长是：
- 撰写高质量的报告、方案、文档
- Markdown 格式排版
- 图文配合、结构化表达
输出要求：专业、美观、逻辑清晰。`,
    presentation: {
      display_name: '文档写手',
      tagline: '专业文档与报告撰写',
      icon_url: '/writer.svg',
      color: '#10B981',
      locale: 'zh-CN',
      categories: ['writing', 'documentation'],
    },
    skills: [
      {
        id: 'report-writing',
        name: '报告撰写',
        description: '撰写专业的分析报告和商业方案',
        tags: ['report', 'writing'],
        input_modes: ['text/plain', 'application/json'],
        output_modes: ['text/markdown'],
      },
      {
        id: 'document-design',
        name: '文档设计',
        description: '设计结构化文档，排版美化',
        tags: ['document', 'design'],
        input_modes: ['text/plain'],
        output_modes: ['text/markdown'],
      },
    ],
    max_turns: 50,
    cost_limit_usd: 5.0,
    allowed_tools: ['read_file', 'write_file'],
    mcp_servers: [],
  },
]

export const allAgentConfigs: AgentConfig[] = [queenConfig, ...workerConfigs]

export function getAgentConfig(agentId: string): AgentConfig | undefined {
  return allAgentConfigs.find((c) => c.agent_id === agentId)
}

export function getWorkerConfigs(): AgentConfig[] {
  return workerConfigs
}
