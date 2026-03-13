"use client"

import { useEffect, useState, useCallback } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Clock,
  DollarSign,
  Cpu,
  FileText,
  X,
  CheckCircle,
  XCircle,
  Loader2,
} from "lucide-react"
import { TraceTimeline, type TimelineEntry } from "./trace-timeline"

interface TaskData {
  id: string
  title: string
  description: string | null
  status: string
  agent_id: string | null
  cost_usd: number
  input_tokens: number
  output_tokens: number
  result: string | null
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  trace_id: string | null
}

interface TaskTraceDrawerProps {
  taskId: string | null
  open: boolean
  onClose: () => void
}

const STATUS_STYLES: Record<string, { label: string; color: string }> = {
  pending:    { label: "待执行", color: "text-gray-500" },
  running:    { label: "执行中", color: "text-blue-600" },
  working:    { label: "执行中", color: "text-blue-600" },
  completed:  { label: "已完成", color: "text-green-600" },
  failed:     { label: "失败",   color: "text-red-600" },
  cancelled:  { label: "已取消", color: "text-gray-500" },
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

export function TaskTraceDrawer({ taskId, open, onClose }: TaskTraceDrawerProps) {
  const [task, setTask] = useState<TaskData | null>(null)
  const [timeline, setTimeline] = useState<TimelineEntry[]>([])
  const [loading, setLoading] = useState(false)

  const fetchTrace = useCallback(async () => {
    if (!taskId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/tasks/${taskId}/trace`)
      if (res.ok) {
        const data = await res.json()
        setTask(data.task)
        setTimeline(data.timeline || [])
      }
    } catch (err) {
      console.error("Failed to load task trace:", err)
    } finally {
      setLoading(false)
    }
  }, [taskId])

  useEffect(() => {
    if (open && taskId) fetchTrace()
  }, [open, taskId, fetchTrace])

  const statusInfo = task ? STATUS_STYLES[task.status] || STATUS_STYLES.pending : STATUS_STYLES.pending

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-[520px] sm:max-w-[520px] overflow-y-auto p-0">
        <SheetHeader className="px-6 pt-6 pb-4 border-b sticky top-0 bg-background z-10">
          <div className="flex items-center justify-between">
            <SheetTitle className="text-base font-semibold">
              Task Trace
            </SheetTitle>
            <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
              <X className="h-4 w-4" />
            </Button>
          </div>
          {task && (
            <div className="space-y-2 mt-2">
              <p className="text-sm font-medium">{task.title}</p>
              {task.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {task.description}
                </p>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  variant="outline"
                  className={`text-xs ${statusInfo.color}`}
                >
                  {task.status === "completed" && <CheckCircle className="mr-1 h-3 w-3" />}
                  {task.status === "failed" && <XCircle className="mr-1 h-3 w-3" />}
                  {statusInfo.label}
                </Badge>
                {task.agent_id && (
                  <Badge variant="secondary" className="text-[10px] font-mono">
                    @{task.agent_id}
                  </Badge>
                )}
                {task.trace_id && (
                  <Badge variant="outline" className="text-[9px] font-mono">
                    {task.trace_id.slice(0, 16)}
                  </Badge>
                )}
              </div>
            </div>
          )}
        </SheetHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : task ? (
          <Tabs defaultValue="trace" className="flex-1">
            <TabsList className="mx-6 mt-4 grid w-auto grid-cols-3">
              <TabsTrigger value="trace" className="text-xs">
                Trace
              </TabsTrigger>
              <TabsTrigger value="result" className="text-xs">
                结果
              </TabsTrigger>
              <TabsTrigger value="meta" className="text-xs">
                元数据
              </TabsTrigger>
            </TabsList>

            <TabsContent value="trace" className="px-6 py-4">
              <TraceTimeline entries={timeline} />
            </TabsContent>

            <TabsContent value="result" className="px-6 py-4 space-y-4">
              {task.result ? (
                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">执行结果</span>
                  </div>
                  <div className="text-sm text-muted-foreground whitespace-pre-wrap max-h-[60vh] overflow-y-auto leading-relaxed">
                    {task.result}
                  </div>
                </div>
              ) : task.error_message ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <XCircle className="h-4 w-4 text-red-500" />
                    <span className="text-sm font-medium text-red-700">错误</span>
                  </div>
                  <p className="text-sm text-red-600">{task.error_message}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">
                  尚无结果
                </p>
              )}
            </TabsContent>

            <TabsContent value="meta" className="px-6 py-4">
              <div className="space-y-3">
                <MetaRow icon={Clock} label="耗时" value={duration(task.started_at, task.completed_at)} />
                <MetaRow icon={DollarSign} label="成本" value={`$${task.cost_usd?.toFixed(6) || "0"}`} />
                <MetaRow icon={Cpu} label="Input Tokens" value={String(task.input_tokens || 0)} />
                <MetaRow icon={Cpu} label="Output Tokens" value={String(task.output_tokens || 0)} />
                <MetaRow icon={Clock} label="开始时间" value={task.started_at ? new Date(task.started_at).toLocaleString("zh-CN") : "—"} />
                <MetaRow icon={Clock} label="完成时间" value={task.completed_at ? new Date(task.completed_at).toLocaleString("zh-CN") : "—"} />
                <MetaRow icon={FileText} label="Task ID" value={task.id} mono />
                <MetaRow icon={FileText} label="Trace ID" value={task.trace_id || "—"} mono />
              </div>
            </TabsContent>
          </Tabs>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function MetaRow({
  icon: Icon,
  label,
  value,
  mono = false,
}: {
  icon: typeof Clock
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-dashed last:border-0">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <span className={`text-sm ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </span>
    </div>
  )
}
