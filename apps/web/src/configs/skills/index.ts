import type { AIPSkill } from '@/lib/aip/types'

export const SHARED_SKILLS: Record<string, AIPSkill> = {
  planning: {
    id: 'planning',
    name: '任务规划',
    description: '将用户目标分解为可执行任务并定义依赖关系',
    tags: ['queen', 'planning', 'dag'],
    input_modes: ['text/plain'],
    output_modes: ['application/json'],
  },
  delegation: {
    id: 'delegation',
    name: '任务分派',
    description: '按角色能力分派任务并持续跟踪状态',
    tags: ['queen', 'dispatch'],
    input_modes: ['application/json'],
    output_modes: ['application/json'],
  },
  'gitlab-access-admin': {
    id: 'gitlab-access-admin',
    name: 'GitLab 权限管理',
    description: '为指定 agent 开通或调整共享仓库权限',
    tags: ['queen', 'gitlab', 'access-control'],
    input_modes: ['application/json'],
    output_modes: ['application/json'],
  },
  'backend-dev': {
    id: 'backend-dev',
    name: '后端开发',
    description: 'API 设计、服务实现、数据模型与接口联调',
    tags: ['backend', 'api', 'database'],
    input_modes: ['text/plain', 'application/json'],
    output_modes: ['text/markdown', 'application/json'],
  },
  'frontend-uiux': {
    id: 'frontend-uiux',
    name: '前端 UI/UX',
    description: '页面实现、交互设计、可用性与视觉一致性优化',
    tags: ['frontend', 'ui', 'ux'],
    input_modes: ['text/plain', 'application/json'],
    output_modes: ['text/markdown', 'application/json'],
  },
  qa: {
    id: 'qa',
    name: '测试与质量保障',
    description: '测试设计、回归验证、缺陷定位与验收建议',
    tags: ['qa', 'testing', 'quality'],
    input_modes: ['text/plain', 'application/json'],
    output_modes: ['text/markdown', 'application/json'],
  },
  explorer: {
    id: 'explorer',
    name: '探索调研',
    description: '技术调研、信息收集、方案比选与风险识别',
    tags: ['research', 'explore'],
    input_modes: ['text/plain'],
    output_modes: ['text/markdown', 'application/json'],
  },
  bizdev: {
    id: 'bizdev',
    name: '业务与产品分析',
    description: '需求分析、竞品研究、业务价值评估与策略建议',
    tags: ['business', 'product', 'analysis'],
    input_modes: ['text/plain', 'application/json'],
    output_modes: ['text/markdown'],
  },
  reporter: {
    id: 'reporter',
    name: '报告整合',
    description: '汇总多 agent 结果并产出结构化最终报告',
    tags: ['report', 'summary'],
    input_modes: ['application/json', 'text/markdown'],
    output_modes: ['text/markdown'],
  },
}

export function resolveSkills(skillIds: string[]): AIPSkill[] {
  return skillIds.map((id) => {
    const def = SHARED_SKILLS[id]
    if (!def) {
      throw new Error(`Unknown skill id: ${id}`)
    }
    return def
  })
}

export function listSharedSkillIds(): string[] {
  return Object.keys(SHARED_SKILLS)
}
