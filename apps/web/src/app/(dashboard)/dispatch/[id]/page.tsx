"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowLeft,
  CheckCircle,
  Circle,
  Clock,
  Crown,
  DollarSign,
  Cpu,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  XCircle,
  Search,
} from "lucide-react"
import { TraceTimeline, type TimelineEntry } from "@/components/trace/trace-timeline"
import { TaskTraceDrawer } from "@/components/trace/task-trace-drawer"

interface GoalSummary {
  id: string
  trace_id: string | null
  original_input: string
  status: string
  created_at: string
}

interface TaskSummary {
  id: string
  title: string
  status: string
  agent_id: string | null
  trace_id: string | null
  started_at: string | null
  completed_at: string | null
  cost_usd: number
  input_tokens: number
  output_tokens: number
}

const GOAL_STATUS: Record<string, { label: string; color: string }> = {
  pending:            { label: "待处理",   color: "bg-gray-100 text-gray-700" },
  decomposing:        { label: "分解中",   color: "bg-amber-100 text-amber-700" },
  ready:              { label: "就绪",     color: "bg-sky-100 text-sky-700" },
  approval_required:  { label: "待审批",   color: "bg-amber-100 text-amber-700" },
  running:            { label: "执行中",   color: "bg-blue-100 text-blue-700" },
  completed:          { label: "已完成",   color: "bg-green-100 text-green-700" },
  failed:             { label: "失败",     color: "bg-red-100 text-red-700" },
}

const TASK_STATUS_ICON: Record<string, typeof Circle> = {
  completed: CheckCircle,
  failed: XCircle,
  running: Play,
}

function duration(start: string | null, end: string | null): string {
  if (!start) return "—"
  const s = new Date(start).getTime()
  const e = end ? new Date(end).getTime() : Date.now()
  const ms = e - s
  if (ms < 1000) return `${ms}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  return `${(ms / 60_000).toFixed(1)}m`
}

export default function GoalDetailPage() {
  const params = useParams()
  const router = useRouter()
  const goalId = params.id as string

  const [goal, setGoal] = useState<GoalSummary | null>(null)
  const [tasks, setTasks] = useState<TaskSummary[]>([])
  const [timeline, setTimeline] = useState<TimelineEntry[]>([])
  const [counts, setCounts] = useState({ trace_events: 0, aip_messages: 0, task_logs: 0 })
  const [loading, setLoading] = useState(true)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const fetchTrace = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/goals/${goalId}/trace`)
      if (res.ok) {
        const data = await res.json()
        setGoal(data.goal)
        setTasks(data.tasks || [])
        setTimeline(data.timeline || [])
        setCounts(data.counts || { trace_events: 0, aip_messages: 0, task_logs: 0 })
      }
    } catch (err) {
      console.error("Failed to load goal trace:", err)
    } finally {
      setLoading(false)
    }
  }, [goalId])

  useEffect(() => {
    fetchTrace()
  }, [fetchTrace])

  const totalCost = tasks.reduce((s, t) => s + (t.cost_usd || 0), 0)
  const totalIn = tasks.reduce((s, t) => s + (t.input_tokens || 0), 0)
  const totalOut = tasks.reduce((s, t) => s + (t.output_tokens || 0), 0)
  const completedCount = tasks.filter((t) => t.status === "completed").length
  const failedCount = tasks.filter((t) => t.status === "failed").length
  const goalStatus = goal ? GOAL_STATUS[goal.status] || GOAL_STATUS.pending : GOAL_STATUS.pending

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!goal) {
    return (
      <div className="text-center py-24">
        <p className="text-muted-foreground">目标不存在</p>
        <Button variant="outline" className="mt-4" onClick={() => router.push("/dispatch")}>
          返回调度台
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => router.push("/dispatch")}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Crown className="h-5 w-5 text-amber-500" />
            <h1 className="text-xl font-semibold">目标追踪</h1>
            <Badge className={`text-xs ${goalStatus.color}`}>
              {goalStatus.label}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground ml-11 max-w-2xl">
            {goal.original_input}
          </p>
          <div className="flex items-center gap-3 ml-11 text-[11px] text-muted-foreground/60 font-mono">
            {goal.trace_id && <span>trace:{goal.trace_id.slice(0, 20)}</span>}
            <span>{new Date(goal.created_at).toLocaleString("zh-CN")}</span>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={fetchTrace}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />
          刷新
        </Button>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={CheckCircle} label="任务" value={`${completedCount}/${tasks.length}`} sub={failedCount > 0 ? `${failedCount} 失败` : undefined} subColor="text-red-500" />
        <StatCard icon={DollarSign} label="总成本" value={`$${totalCost.toFixed(4)}`} />
        <StatCard icon={Cpu} label="Tokens" value={`${((totalIn + totalOut) / 1000).toFixed(1)}k`} sub={`${(totalIn/1000).toFixed(1)}k in / ${(totalOut/1000).toFixed(1)}k out`} />
        <StatCard icon={Clock} label="事件" value={String(counts.trace_events + counts.aip_messages)} sub={`${counts.trace_events} trace · ${counts.aip_messages} AIP`} />
      </div>

      {/* Main content */}
      <Tabs defaultValue="tasks" className="space-y-4">
        <TabsList>
          <TabsTrigger value="tasks">任务 ({tasks.length})</TabsTrigger>
          <TabsTrigger value="trace">Trace ({timeline.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks">
          <div className="space-y-2">
            {tasks.map((task) => {
              const StatusIcon = TASK_STATUS_ICON[task.status] || Circle
              const isActive = task.status === "running" || task.status === "working"
              return (
                <div
                  key={task.id}
                  className="group flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50 cursor-pointer"
                  onClick={() => {
                    setSelectedTaskId(task.id)
                    setDrawerOpen(true)
                  }}
                >
                  <StatusIcon
                    className={`h-4 w-4 shrink-0 ${
                      task.status === "completed"
                        ? "text-green-500"
                        : task.status === "failed"
                          ? "text-red-500"
                          : isActive
                            ? "text-blue-500"
                            : "text-muted-foreground"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">
                        {task.title}
                      </span>
                      {task.agent_id && (
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted rounded px-1.5 py-0.5">
                          @{task.agent_id}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span>{duration(task.started_at, task.completed_at)}</span>
                      {task.cost_usd > 0 && (
                        <span className="text-emerald-600">${task.cost_usd.toFixed(4)}</span>
                      )}
                      {(task.input_tokens > 0 || task.output_tokens > 0) && (
                        <span>
                          {task.input_tokens + task.output_tokens} tokens
                        </span>
                      )}
                    </div>
                  </div>
                  <Search className="h-3.5 w-3.5 text-muted-foreground/40 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              )
            })}
            {tasks.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-8">
                尚无任务
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="trace">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">
                完整 Trace 时间线
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                从用户指令到任务完成的全链路追踪
              </p>
            </CardHeader>
            <CardContent>
              <TraceTimeline entries={timeline} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Task trace drawer */}
      <TaskTraceDrawer
        taskId={selectedTaskId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  subColor,
}: {
  icon: typeof Clock
  label: string
  value: string
  sub?: string
  subColor?: string
}) {
  return (
    <Card>
      <CardContent className="pt-4 pb-3 px-4">
        <div className="flex items-center gap-2 mb-1">
          <Icon className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">{label}</span>
        </div>
        <div className="text-lg font-semibold">{value}</div>
        {sub && (
          <p className={`text-[11px] ${subColor || "text-muted-foreground"}`}>
            {sub}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
