"use client"

import { useEffect, useRef, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Square, Globe, FileText } from "lucide-react"
import type { Task, TaskLog } from "@/types/database"

interface TaskLogViewerProps {
  task: Task
  /** 嵌入模式：无外层 Card 包裹，用于 WorkspaceDialog 内部 */
  embedded?: boolean
  /** 收到 artifact 类型日志时回调 */
  onArtifact?: (log: TaskLog) => void
}

const logTypeStyles: Record<string, string> = {
  text: "text-foreground",
  tool_start: "text-blue-500",
  tool_end: "text-blue-400",
  thinking: "text-purple-500 italic",
  artifact: "text-green-500",
  error: "text-red-500",
  system: "text-muted-foreground",
}

const logTypeLabels: Record<string, string> = {
  text: "",
  tool_start: "🔧 ",
  tool_end: "✅ ",
  thinking: "💭 ",
  artifact: "📄 ",
  error: "❌ ",
  system: "⚙️ ",
}

export function TaskLogViewer({ task, embedded, onArtifact }: TaskLogViewerProps) {
  const [logs, setLogs] = useState<TaskLog[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  const onArtifactRef = useRef(onArtifact)
  onArtifactRef.current = onArtifact

  useEffect(() => {
    if (!task?.id) return

    const abortController = new AbortController()

    // 先加载历史日志
    fetch(`/api/tasks/${task.id}/logs`, { signal: abortController.signal })
      .then((res) => res.json())
      .then((data) => {
        if (!abortController.signal.aborted) {
          const loadedLogs = (data.logs || []) as TaskLog[]
          setLogs(loadedLogs)
          // 通知历史 artifact
          loadedLogs.forEach((log) => {
            if (log.log_type === "artifact" && log.metadata?.tool) {
              onArtifactRef.current?.(log)
            }
          })
        }
      })
      .catch((err) => {
        if (err.name !== "AbortError") console.error("获取日志失败:", err)
      })

    // 如果任务正在运行，连接 SSE
    if (task.status === "running") {
      const es = new EventSource(`/api/tasks/${task.id}/stream`)
      eventSourceRef.current = es
      setIsStreaming(true)

      es.onmessage = (event) => {
        try {
          const log = JSON.parse(event.data) as TaskLog
          setLogs((prev) => [...prev, log])
          // 通知实时 artifact
          if (log.log_type === "artifact" && log.metadata?.tool) {
            onArtifactRef.current?.(log)
          }
        } catch {
          // 忽略非 JSON 消息
        }
      }

      es.addEventListener("done", () => {
        es.close()
        setIsStreaming(false)
      })

      es.onerror = () => {
        es.close()
        setIsStreaming(false)
      }
    } else {
      setIsStreaming(false)
    }

    return () => {
      abortController.abort()
      eventSourceRef.current?.close()
      eventSourceRef.current = null
    }
  }, [task.id, task.status])

  // 自动滚动到底部
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [logs])

  async function handleStop() {
    try {
      await fetch(`/api/tasks/${task.id}/stop`, { method: "POST" })
    } catch (err) {
      console.error("中断任务失败:", err)
    }
  }

  function handleArtifactClick(log: TaskLog) {
    onArtifact?.(log)
  }

  const logList = (
    <ScrollArea className="h-full">
      <div className="space-y-0.5 p-4 font-mono text-xs">
        {logs.length === 0 && !task.result ? (
          <p className="text-muted-foreground">等待日志输出...</p>
        ) : (
          <>
            {logs.map((log) => {
              const isArtifact = log.log_type === "artifact" && log.metadata?.tool
              const artifactTool = log.metadata?.tool as string | undefined

              return (
                <div
                  key={log.id}
                  className={`whitespace-pre-wrap break-all ${logTypeStyles[log.log_type] || ""} ${
                    isArtifact ? "cursor-pointer rounded px-1 -mx-1 hover:bg-muted/50" : ""
                  }`}
                  onClick={isArtifact ? () => handleArtifactClick(log) : undefined}
                >
                  <span className="mr-2 text-muted-foreground opacity-50">
                    {new Date(log.created_at).toLocaleTimeString("zh-CN")}
                  </span>
                  {isArtifact ? (
                    <span className="inline-flex items-center gap-1">
                      {artifactTool === "browser" ? (
                        <Globe className="inline h-3 w-3" />
                      ) : (
                        <FileText className="inline h-3 w-3" />
                      )}
                      {log.content}
                    </span>
                  ) : (
                    <>
                      {logTypeLabels[log.log_type]}
                      {log.content}
                    </>
                  )}
                </div>
              )
            })}
            {logs.length === 0 && task.result && (
              <div className="whitespace-pre-wrap break-all text-foreground">
                {task.result}
              </div>
            )}
          </>
        )}
        {isStreaming && (
          <div className="animate-pulse text-muted-foreground">▌</div>
        )}
        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  )

  // 嵌入模式：无 Card 包裹
  if (embedded) {
    return (
      <div className="flex h-full flex-col">
        {/* 简化头部 */}
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span className="text-xs font-medium">行动日志</span>
          <div className="flex items-center gap-2">
            {isStreaming && (
              <Badge variant="default" className="animate-pulse text-[10px]">
                实时
              </Badge>
            )}
            {task.status === "running" && (
              <Button size="sm" variant="destructive" onClick={handleStop} className="h-6 text-xs px-2">
                <Square className="mr-1 h-3 w-3" />
                中断
              </Button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          {logList}
        </div>
      </div>
    )
  }

  // 独立模式：保留原始 Card 布局
  return (
    <Card className="flex h-[600px] flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{task.title}</CardTitle>
          <div className="flex items-center gap-2">
            {isStreaming && (
              <Badge variant="default" className="animate-pulse">
                实时日志
              </Badge>
            )}
            <Badge variant={task.status === "completed" ? "secondary" : task.status === "failed" ? "destructive" : "outline"}>
              {task.status === "completed" ? "已完成" : task.status === "running" ? "执行中" : task.status === "failed" ? "失败" : task.status}
            </Badge>
            {task.status === "running" && (
              <Button size="sm" variant="destructive" onClick={handleStop}>
                <Square className="mr-1 h-3 w-3" />
                中断
              </Button>
            )}
          </div>
        </div>
        <div className="flex gap-4 text-xs text-muted-foreground">
          <span>Tokens: {(task.input_tokens || 0) + (task.output_tokens || 0)}</span>
          <span>成本: ${(task.cost_usd || 0).toFixed(4)}</span>
          {task.started_at && (
            <span>
              开始: {new Date(task.started_at).toLocaleTimeString("zh-CN")}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden p-0">
        {logList}
      </CardContent>
    </Card>
  )
}
