"use client"

import { useEffect, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  CheckCircle,
  Circle,
  Clock,
  Crown,
  DollarSign,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
  Activity,
} from "lucide-react"

interface TraceItem {
  goal_id: string
  trace_id: string
  input: string
  status: string
  cost_usd: number
  tokens: { input: number; output: number }
  tasks: { total: number; completed: number; failed: number; running: number }
  created_at: string
  updated_at: string
}

const STATUS_META: Record<string, { label: string; color: string; icon: typeof Circle }> = {
  pending:            { label: "待处理", color: "text-gray-500",  icon: Circle },
  decomposing:        { label: "分解中", color: "text-amber-500", icon: Clock },
  ready:              { label: "就绪",   color: "text-sky-500",   icon: Circle },
  approval_required:  { label: "待审批", color: "text-amber-500", icon: Clock },
  running:            { label: "执行中", color: "text-blue-500",  icon: Activity },
  completed:          { label: "已完成", color: "text-green-500", icon: CheckCircle },
  failed:             { label: "失败",   color: "text-red-500",   icon: XCircle },
}

function relativeTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime()
  if (diff < 60_000) return "刚刚"
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} 小时前`
  return `${Math.floor(diff / 86400_000)} 天前`
}

export default function TracePage() {
  const [traces, setTraces] = useState<TraceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>("all")
  const router = useRouter()

  const fetchTraces = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/traces?limit=100")
      if (res.ok) {
        const data = await res.json()
        setTraces(data.traces || [])
      }
    } catch (err) {
      console.error("Failed to load traces:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTraces()
  }, [fetchTraces])

  const filtered = filter === "all"
    ? traces
    : traces.filter((t) => t.status === filter)

  const totalCost = traces.reduce((s, t) => s + (t.cost_usd || 0), 0)
  const totalTasks = traces.reduce((s, t) => s + t.tasks.total, 0)
  const completedGoals = traces.filter((t) => t.status === "completed").length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Search className="h-5 w-5 text-muted-foreground" />
            Trace Observatory
          </h1>
          <p className="text-muted-foreground text-sm">
            全链路追踪 — 每个指令从分解到执行的完整生命周期
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchTraces}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />
          刷新
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-4 gap-3">
        <MiniStat label="Traces" value={String(traces.length)} />
        <MiniStat label="已完成" value={String(completedGoals)} />
        <MiniStat label="总任务" value={String(totalTasks)} />
        <MiniStat label="总成本" value={`$${totalCost.toFixed(2)}`} />
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2">
        {["all", "running", "completed", "failed"].map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            className="text-xs h-7"
            onClick={() => setFilter(f)}
          >
            {f === "all" ? "全部" : (STATUS_META[f]?.label || f)}
            {f !== "all" && (
              <span className="ml-1 opacity-60">
                {traces.filter((t) => t.status === f).length}
              </span>
            )}
          </Button>
        ))}
      </div>

      {/* Trace list */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Search className="h-10 w-10 mb-3 opacity-30" />
          <p className="text-sm">暂无 Trace 记录</p>
          <p className="text-xs mt-1">在 Queen 调度台提交目标后，Trace 将自动生成</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((trace) => {
            const meta = STATUS_META[trace.status] || STATUS_META.pending
            const StatusIcon = meta.icon
            const progress = trace.tasks.total > 0
              ? Math.round((trace.tasks.completed / trace.tasks.total) * 100)
              : 0

            return (
              <div
                key={trace.goal_id}
                className="group flex items-center gap-4 rounded-lg border p-4 transition-all hover:bg-muted/50 hover:border-muted-foreground/20 cursor-pointer"
                onClick={() => router.push(`/dispatch/${trace.goal_id}`)}
              >
                {/* Status icon */}
                <div className="relative shrink-0">
                  <StatusIcon className={`h-5 w-5 ${meta.color}`} />
                  {trace.status === "running" && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate group-hover:text-foreground">
                    {trace.input}
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Crown className="h-3 w-3" />
                      {trace.tasks.completed}/{trace.tasks.total} 任务
                    </span>
                    {trace.cost_usd > 0 && (
                      <span className="flex items-center gap-1">
                        <DollarSign className="h-3 w-3" />
                        ${trace.cost_usd.toFixed(4)}
                      </span>
                    )}
                    {(trace.tokens.input + trace.tokens.output) > 0 && (
                      <span>
                        {((trace.tokens.input + trace.tokens.output) / 1000).toFixed(1)}k tokens
                      </span>
                    )}
                    <span className="ml-auto">{relativeTime(trace.created_at)}</span>
                  </div>
                </div>

                {/* Progress + badge */}
                <div className="flex items-center gap-3 shrink-0">
                  {trace.tasks.total > 0 && (
                    <div className="w-16">
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            trace.tasks.failed > 0
                              ? "bg-red-500"
                              : progress === 100
                                ? "bg-green-500"
                                : "bg-blue-500"
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${meta.color} shrink-0`}
                  >
                    {meta.label}
                  </Badge>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-4 pb-3 px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold">{value}</p>
      </CardContent>
    </Card>
  )
}
