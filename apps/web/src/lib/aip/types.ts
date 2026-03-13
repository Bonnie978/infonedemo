// ============================================================
// AIP (Agent Interaction Protocol) — Core Type Definitions
// Aligned with: https://github.com/phanhom/aip spec/specification.md
// ============================================================

export const AIP_VERSION = '1.0' as const

// ------ Actions ------

export type AIPAction =
  | 'user_instruction'
  | 'assign_task'
  | 'report_result'
  | 'report_progress'
  | 'request_input'
  | 'provide_input'
  | 'cancel_task'
  | 'query_status'
  | 'request_approval'
  | 'grant_approval'
  | 'deny_approval'
  | 'delegate'
  | 'escalate'

// ------ Task State Machine ------
// submitted → working → completed
//                ├──→ input_required → working
//                ├──→ failed
//                └──→ canceled

export type AIPTaskState =
  | 'submitted'
  | 'working'
  | 'input_required'
  | 'completed'
  | 'failed'
  | 'canceled'

// ------ Governance ------

export type ApprovalState = 'pending' | 'approved' | 'denied' | 'not_required'

export interface AIPConstraint {
  type: 'budget' | 'deadline' | 'scope' | 'policy' | 'custom'
  key: string
  value: string | number | boolean
  description?: string
}

export interface AIPGovernance {
  authority_weight: number // 0-100, organizational authority
  requires_approval: boolean
  approval_state: ApprovalState
  approved_by?: string
  constraints: AIPConstraint[]
}

// ------ Message Envelope ------

export interface AIPMessage {
  version: typeof AIP_VERSION
  message_id: string
  from: string
  to: string
  action: AIPAction
  intent: string

  // Payload
  payload?: Record<string, unknown>
  task_id?: string
  parent_message_id?: string

  // Governance
  governance?: Partial<AIPGovernance>

  // Observability
  trace_id?: string
  correlation_id?: string
  timestamp?: string
}

// ------ Acknowledgement ------

export interface AIPAck {
  ok: boolean
  message_id: string
  to: string
  status: 'received' | 'rejected' | 'queued'
  task_id?: string
  error?: string
  timestamp: string
}

// ------ SSE Event Types ------

export type AIPEventType =
  | 'status'
  | 'message'
  | 'artifact'
  | 'progress'
  | 'error'
  | 'done'
  | 'approval_required'
  | 'input_required'

export interface AIPSSEEvent {
  event: AIPEventType
  data: Record<string, unknown>
}

export interface AIPStatusEvent {
  task_id: string
  state: AIPTaskState
  progress?: number // 0.0 - 1.0
  message?: string
}

export interface AIPArtifactEvent {
  artifact_id: string
  name: string
  mime_type: string
  uri?: string
  content?: string
}

// ------ Agent Card (Discovery) ------

export interface AIPSkill {
  id: string
  name: string
  description: string
  tags: string[]
  input_modes: string[]
  output_modes: string[]
  input_schema?: Record<string, unknown>
}

export interface AIPPresentation {
  display_name: string
  tagline: string
  icon_url?: string
  color?: string
  locale: string
  categories: string[]
  provider?: { name: string; url?: string }
}

export interface AIPAgentCard {
  agent_id: string
  role: string
  namespace: string
  version: typeof AIP_VERSION
  presentation: AIPPresentation
  skills: AIPSkill[]
  engine: string
  model: string
  authentication?: { schemes: string[] }
  supported_versions: string[]

  // Runtime status
  status: 'idle' | 'busy' | 'paused' | 'error' | 'offline'
  current_task_id?: string | null
  uptime_ms?: number
  total_tasks_completed?: number
}

// ------ Colony Status (Ants concept) ------

export type StatusScope = 'self' | 'colony' | 'subtree'

export interface AIPColonyStatus {
  queen: AIPAgentCard
  workers: AIPAgentCard[]
  active_tasks: number
  total_capacity: number
  available_capacity: number
  topology: AIPTopologyNode[]
}

export interface AIPTopologyNode {
  agent_id: string
  role: string
  children: AIPTopologyNode[]
}
