import { getConfig } from '@/lib/config'
import { createLogger } from '@/lib/logger'

const log = createLogger('AIP:Trace')

// ------ Trace Context ------

export interface TraceContext {
  trace_id: string
  agent_id: string
  parent_span_id?: string
  span_id: string
}

export function createTrace(agentId: string): TraceContext {
  return {
    trace_id: `trace-${crypto.randomUUID()}`,
    agent_id: agentId,
    span_id: `span-${crypto.randomUUID()}`,
  }
}

export function childSpan(parent: TraceContext, agentId: string): TraceContext {
  return {
    trace_id: parent.trace_id,
    agent_id: agentId,
    parent_span_id: parent.span_id,
    span_id: `span-${crypto.randomUUID()}`,
  }
}

// ------ Structured Trace Events ------

export type TraceEventType =
  | 'user_instruction'
  | 'decompose_start'
  | 'decompose_done'
  | 'delegate'
  | 'assign_task'
  | 'run_task_start'
  | 'run_task_done'
  | 'llm_call'
  | 'tool_call'
  | 'approval_requested'
  | 'approval_resolved'
  | 'input_requested'
  | 'input_provided'
  | 'error'

export interface TraceEvent {
  ts: string
  trace_id: string
  span_id: string
  agent_id: string
  event: TraceEventType
  data: Record<string, unknown>
}

export function emitTrace(ctx: TraceContext, event: TraceEventType, data: Record<string, unknown> = {}): TraceEvent {
  const entry: TraceEvent = {
    ts: new Date().toISOString(),
    trace_id: ctx.trace_id,
    span_id: ctx.span_id,
    agent_id: ctx.agent_id,
    event,
    data,
  }

  if (getConfig().ants.trace_log) {
    log.debug(`${event}`, { trace_id: ctx.trace_id, agent: ctx.agent_id, ...data })
  }

  return entry
}

// ------ Latency Helpers ------

export function startTimer(): () => number {
  const start = performance.now()
  return () => Math.round(performance.now() - start)
}
