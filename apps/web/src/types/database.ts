// 数据库类型定义 — 与 Supabase Schema + AIP 扩展对应

export type GoalStatus = 'pending' | 'decomposing' | 'ready' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'approval_required'
export type TaskStatus = 'pending' | 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'submitted' | 'working' | 'input_required' | 'canceled'
export type WorkerStatus = 'idle' | 'busy' | 'paused' | 'error' | 'offline'
export type LogType = 'text' | 'tool_start' | 'tool_end' | 'thinking' | 'artifact' | 'error' | 'system'
export type ArtifactType = 'text' | 'code' | 'file' | 'image' | 'data'
export type AlertScope = 'task' | 'worker' | 'goal' | 'global'
export type AlertAction = 'warn' | 'pause' | 'terminate'
export type ReportType = 'daily' | 'weekly' | 'monthly' | 'custom'
export type ApprovalState = 'pending' | 'approved' | 'denied' | 'not_required'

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
  soul_md: string | null
  constraint_md: string | null
  cost_limit_usd: number
  max_turns: number
  is_builtin: boolean
  // AIP Agent Card fields
  agent_id: string | null
  role: string | null
  namespace: string | null
  presentation: Record<string, unknown> | null
  skills_aip: Record<string, unknown>[] | null
  supported_versions: string[] | null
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
  // AIP fields
  trace_id: string | null
  authority_weight: number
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
  // AIP fields
  trace_id: string | null
  agent_id: string | null
  aip_message_id: string | null
  requires_approval: boolean
  approval_state: ApprovalState
  approved_by: string | null
  authority_weight: number
  estimated_budget_usd: number | null
  constraints_json: Record<string, unknown>[] | null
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
  trace_id: string | null
  agent_id: string | null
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

// AIP Protocol Records
export interface AIPMessageRecord {
  id: string
  message_id: string
  version: string
  from_agent: string
  to_agent: string
  action: string
  intent: string | null
  task_id: string | null
  trace_id: string | null
  correlation_id: string | null
  parent_message_id: string | null
  payload: Record<string, unknown> | null
  governance: Record<string, unknown> | null
  ack_status: string | null
  ack_error: string | null
  created_at: string
}

export interface TraceEvent {
  id: string
  trace_id: string
  span_id: string
  parent_span_id: string | null
  agent_id: string
  event: string
  data: Record<string, unknown>
  ts: string
}

export interface ApprovalRecord {
  id: string
  task_id: string | null
  goal_id: string | null
  requested_by: string
  approved_by: string | null
  state: ApprovalState
  reason: string | null
  constraints_snapshot: Record<string, unknown> | null
  created_at: string
  resolved_at: string | null
}

// 任务树节点 (Queen 分解结果)
export interface TaskTreeNode {
  title: string
  description: string
  worker_type: string
  agent_id?: string
  priority: number
  dependencies: number[]
  estimated_budget_usd?: number
  requires_approval?: boolean
  children?: TaskTreeNode[]
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Database {}
