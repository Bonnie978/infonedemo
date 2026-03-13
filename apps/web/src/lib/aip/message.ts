import {
  AIP_VERSION,
  type AIPAction,
  type AIPAck,
  type AIPConstraint,
  type AIPGovernance,
  type AIPMessage,
} from './types'

// ------ Message Builder ------

interface BuildMessageOptions {
  from: string
  to: string
  action: AIPAction
  intent: string
  payload?: Record<string, unknown>
  task_id?: string
  parent_message_id?: string
  trace_id?: string
  governance?: Partial<AIPGovernance>
  constraints?: AIPConstraint[]
}

export function buildMessage(opts: BuildMessageOptions): AIPMessage {
  const msg: AIPMessage = {
    version: AIP_VERSION,
    message_id: `msg-${crypto.randomUUID()}`,
    from: opts.from,
    to: opts.to,
    action: opts.action,
    intent: opts.intent,
    timestamp: new Date().toISOString(),
  }

  if (opts.payload) msg.payload = opts.payload
  if (opts.task_id) msg.task_id = opts.task_id
  if (opts.parent_message_id) msg.parent_message_id = opts.parent_message_id
  if (opts.trace_id) msg.trace_id = opts.trace_id

  if (opts.governance || opts.constraints) {
    msg.governance = {
      ...opts.governance,
      constraints: [
        ...(opts.governance?.constraints || []),
        ...(opts.constraints || []),
      ],
    }
  }

  return msg
}

// ------ Acknowledgement Builder ------

export function buildAck(
  msg: AIPMessage,
  status: AIPAck['status'],
  taskId?: string,
  error?: string
): AIPAck {
  return {
    ok: status !== 'rejected',
    message_id: msg.message_id,
    to: msg.from,
    status,
    task_id: taskId,
    error,
    timestamp: new Date().toISOString(),
  }
}

// ------ Convenience Builders ------

export function buildAssignTask(
  from: string,
  to: string,
  intent: string,
  opts: {
    taskId: string
    traceId: string
    payload?: Record<string, unknown>
    governance?: Partial<AIPGovernance>
  }
): AIPMessage {
  return buildMessage({
    from,
    to,
    action: 'assign_task',
    intent,
    task_id: opts.taskId,
    trace_id: opts.traceId,
    payload: opts.payload,
    governance: opts.governance,
  })
}

export function buildReportResult(
  from: string,
  to: string,
  opts: {
    taskId: string
    traceId: string
    result: string
    success: boolean
    costUsd?: number
    artifacts?: { id: string; name: string; mime_type: string }[]
  }
): AIPMessage {
  return buildMessage({
    from,
    to,
    action: 'report_result',
    intent: opts.success ? 'Task completed' : 'Task failed',
    task_id: opts.taskId,
    trace_id: opts.traceId,
    payload: {
      success: opts.success,
      result: opts.result,
      cost_usd: opts.costUsd,
      artifacts: opts.artifacts,
    },
  })
}

export function buildRequestInput(
  from: string,
  to: string,
  opts: {
    taskId: string
    traceId: string
    question: string
    options?: string[]
  }
): AIPMessage {
  return buildMessage({
    from,
    to,
    action: 'request_input',
    intent: opts.question,
    task_id: opts.taskId,
    trace_id: opts.traceId,
    payload: { question: opts.question, options: opts.options },
  })
}

export function buildUserInstruction(
  from: string,
  to: string,
  instruction: string,
  traceId: string
): AIPMessage {
  return buildMessage({
    from,
    to,
    action: 'user_instruction',
    intent: instruction,
    trace_id: traceId,
  })
}
