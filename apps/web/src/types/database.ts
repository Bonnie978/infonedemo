// 数据库类型定义 - 与 Supabase Schema 对应

export type GoalStatus = 'pending' | 'decomposing' | 'ready' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type TaskStatus = 'pending' | 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type WorkerStatus = 'idle' | 'busy' | 'paused' | 'error' | 'offline'
export type LogType = 'text' | 'tool_start' | 'tool_end' | 'thinking' | 'artifact' | 'error' | 'system'
export type ArtifactType = 'text' | 'code' | 'file' | 'image' | 'data'
export type AlertScope = 'task' | 'worker' | 'goal' | 'global'
export type AlertAction = 'warn' | 'pause' | 'terminate'
export type ReportType = 'daily' | 'weekly' | 'monthly' | 'custom'

export interface WorkerType {
  id: string
  name: string
  description: string | null
  avatar: string | null
  engine: string
  model: string
  system_prompt: string
  mcp_servers: Record<string, unknown>[]
  skills: string[]
  allowed_tools: string[]
  claude_md: string | null
  cost_limit_usd: number
  max_turns: number
  is_builtin: boolean
  created_at: string
  updated_at: string
}

export interface Goal {
  id: string
  original_input: string
  status: GoalStatus
  task_tree: TaskTreeNode[] | null
  result_summary: string | null
  total_cost_usd: number
  total_input_tokens: number
  total_output_tokens: number
  created_at: string
  updated_at: string
}

export interface Task {
  id: string
  goal_id: string
  parent_task_id: string | null
  title: string
  description: string | null
  status: TaskStatus
  worker_type_id: string | null
  worker_id: string | null
  priority: number
  dependencies: string[]
  cost_usd: number
  input_tokens: number
  output_tokens: number
  result: string | null
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  // 前端扩展
  worker_type?: WorkerType
  worker?: Worker
  children?: Task[]
}

export interface Worker {
  id: string
  worker_type_id: string
  name: string
  status: WorkerStatus
  current_task_id: string | null
  total_cost_usd: number
  total_tasks_completed: number
  total_input_tokens: number
  total_output_tokens: number
  workspace_path: string | null
  created_at: string
  updated_at: string
  // 前端扩展
  worker_type?: WorkerType
}

export interface TaskLog {
  id: string
  task_id: string
  worker_id: string | null
  log_type: LogType
  content: string
  metadata: Record<string, unknown> | null
  created_at: string
}

export interface CostRecord {
  id: string
  task_id: string | null
  worker_id: string | null
  goal_id: string | null
  model: string
  input_tokens: number
  output_tokens: number
  cost_usd: number
  created_at: string
}

export interface CostAlert {
  id: string
  scope: AlertScope
  scope_id: string | null
  threshold_usd: number
  action: AlertAction
  is_triggered: boolean
  triggered_at: string | null
  created_at: string
}

export interface Report {
  id: string
  report_type: ReportType
  title: string
  period_start: string
  period_end: string
  content_md: string | null
  metrics: Record<string, unknown> | null
  created_at: string
}

export interface Artifact {
  id: string
  task_id: string
  artifact_type: ArtifactType
  name: string
  content: string | null
  file_path: string | null
  metadata: Record<string, unknown> | null
  created_at: string
}

// 任务树节点 (大管家分解结果)
export interface TaskTreeNode {
  title: string
  description: string
  worker_type: string  // 员工类型名称
  priority: number
  dependencies: number[]  // 依赖的任务索引
  children?: TaskTreeNode[]
}

// Supabase Database 类型
// MVP 阶段使用宽松类型, 正式环境应通过 supabase gen types 生成
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Database {}
