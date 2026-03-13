"use client"

import { Badge } from "@/components/ui/badge"
import {
  Crown,
  Bot,
  Play,
  CheckCircle,
  XCircle,
  MessageSquare,
  ArrowRight,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Cpu,
  FileText,
  Layers,
} from "lucide-react"

export interface TimelineEntry {
  ts: string
  type: "trace" | "aip" | "log"
  event: string
  agent_id: string
  task_id?: string
  detail: Record<string, unknown>
}

const EVENT_META: Record<
  string,
  { label: string; icon: typeof Crown; color: string; bg: string }
> = {
  user_instruction:   { label: "用户指令",     icon: MessageSquare, color: "text-blue-600",   bg: "bg-blue-100" },
  decompose_start:    { label: "开始分解",     icon: Layers,        color: "text-amber-600",  bg: "bg-amber-100" },
  decompose_done:     { label: "分解完成",     icon: Layers,        color: "text-amber-600",  bg: "bg-amber-100" },
  delegate:           { label: "任务分派",     icon: ArrowRight,    color: "text-violet-600", bg: "bg-violet-100" },
  assign_task:        { label: "分配任务",     icon: ArrowRight,    color: "text-violet-600", bg: "bg-violet-100" },
  run_task_start:     { label: "开始执行",     icon: Play,          color: "text-sky-600",    bg: "bg-sky-100" },
  run_task_done:      { label: "执行完成",     icon: CheckCircle,   color: "text-green-600",  bg: "bg-green-100" },
  llm_call:           { label: "LLM 调用",    icon: Cpu,           color: "text-indigo-600", bg: "bg-indigo-100" },
  tool_call:          { label: "工具调用",     icon: Zap,           color: "text-orange-600", bg: "bg-orange-100" },
  report_result:      { label: "结果报告",     icon: FileText,      color: "text-green-600",  bg: "bg-green-100" },
  approval_requested: { label: "请求审批",     icon: ShieldCheck,   color: "text-amber-600",  bg: "bg-amber-100" },
  approval_resolved:  { label: "审批完成",     icon: ShieldCheck,   color: "text-green-600",  bg: "bg-green-100" },
  error:              { label: "错误",         icon: XCircle,       color: "text-red-600",    bg: "bg-red-100" },
  system:             { label: "系统日志",     icon: Clock,         color: "text-gray-600",   bg: "bg-gray-100" },
  query_status:       { label: "状态查询",     icon: Bot,           color: "text-gray-600",   bg: "bg-gray-100" },
}

function getEventMeta(event: string) {
  return (
    EVENT_META[event] || {
      label: event,
      icon: Clock,
      color: "text-gray-500",
      bg: "bg-gray-100",
    }
  )
}

function formatTime(ts: string): string {
  const d = new Date(ts)
  return d.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  })
}

function formatDate(ts: string): string {
  const d = new Date(ts)
  return d.toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
  })
}

function AgentBadge({ agentId }: { agentId: string }) {
  const isQueen = agentId === "queen"
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
        isQueen
          ? "bg-amber-100 text-amber-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {isQueen ? (
        <Crown className="h-2.5 w-2.5" />
      ) : (
        <Bot className="h-2.5 w-2.5" />
      )}
      {agentId}
    </span>
  )
}

interface TraceTimelineProps {
  entries: TimelineEntry[]
  filterTaskId?: string
  compact?: boolean
}

export function TraceTimeline({
  entries,
  filterTaskId,
  compact = false,
}: TraceTimelineProps) {
  const filtered = filterTaskId
    ? entries.filter((e) => e.task_id === filterTaskId || !e.task_id)
    : entries

  if (filtered.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <Clock className="h-8 w-8 mb-2 opacity-50" />
        <p className="text-sm">暂无 Trace 事件</p>
      </div>
    )
  }

  // Group by date
  let lastDate = ""

  return (
    <div className="relative">
      {/* Vertical line */}
      <div className="absolute left-[19px] top-0 bottom-0 w-px bg-border" />

      <div className="space-y-0">
        {filtered.map((entry, i) => {
          const meta = getEventMeta(entry.event)
          const Icon = meta.icon
          const date = formatDate(entry.ts)
          const showDate = date !== lastDate
          lastDate = date

          return (
            <div key={`${entry.ts}-${i}`}>
              {showDate && (
                <div className="relative flex items-center py-2 pl-12">
                  <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                    {date}
                  </span>
                </div>
              )}
              <div className="relative flex items-start gap-3 py-1.5 group">
                {/* Icon dot */}
                <div
                  className={`relative z-10 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border-2 border-background ${meta.bg}`}
                >
                  <Icon className={`h-4 w-4 ${meta.color}`} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pt-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm font-medium ${meta.color}`}>
                      {meta.label}
                    </span>
                    <AgentBadge agentId={entry.agent_id} />
                    {entry.type === "aip" && (
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1 py-0 h-4"
                      >
                        AIP
                      </Badge>
                    )}
                    <span className="text-[10px] text-muted-foreground/60 font-mono ml-auto shrink-0">
                      {formatTime(entry.ts)}
                    </span>
                  </div>

                  {!compact && (
                    <div className="mt-0.5">
                      {!!entry.detail.intent && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {String(entry.detail.intent)}
                        </p>
                      )}
                      {!!entry.detail.content && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {String(entry.detail.content)}
                        </p>
                      )}
                      {!!entry.detail.from && !!entry.detail.to && (
                        <p className="text-[11px] text-muted-foreground/70 font-mono">
                          {String(entry.detail.from)} → {String(entry.detail.to)}
                        </p>
                      )}
                      {entry.detail.cost !== undefined && (
                        <span className="text-[11px] text-emerald-600 font-mono">
                          ${Number(entry.detail.cost).toFixed(6)}
                        </span>
                      )}
                      {!!entry.detail.error && (
                        <p className="text-xs text-red-600 mt-0.5">
                          {String(entry.detail.error)}
                        </p>
                      )}
                      {entry.task_id && (
                        <span className="text-[10px] text-muted-foreground/50 font-mono">
                          task:{entry.task_id.slice(0, 8)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
