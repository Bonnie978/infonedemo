"use client"

import { useEffect, useRef, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Square, Download } from "lucide-react"
import type { Task, TaskLog } from "@/types/database"

interface TaskLogViewerProps {
  task: Task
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

export function TaskLogViewer({ task }: TaskLogViewerProps) {
  const [logs, setLogs] = useState<TaskLog[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const eventSourceRef = useRef<EventSource | null>(null)

  useEffect(() => {
    // 先加载历史日志
    fetchLogs()

    // 如果任务正在运行，连接 SSE
    if (task.status === "running") {
      connectSSE()
    }

    return () => {
      eventSourceRef.current?.close()
    }
  }, [task.id, task.status])

  useEffect(() => {
    // 自动滚动到底部
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs])

  async function fetchLogs() {
    try {
      const res = await fetch(`/api/tasks/${task.id}/logs`)
      const data = await res.json()
      setLogs(data.logs || [])
    } catch (err) {
      console.error("获取日志失败:", err)
    }
  }

  function connectSSE() {
    const es = new EventSource(`/api/tasks/${task.id}/stream`)
    eventSourceRef.current = es
    setIsStreaming(true)

    es.onmessage = (event) => {
      try {
        const log = JSON.parse(event.data) as TaskLog
        setLogs((prev) => [...prev, log])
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
  }

  async function handleStop() {
    try {
      await fetch(`/api/tasks/${task.id}/stop`, { method: "POST" })
    } catch (err) {
      console.error("中断任务失败:", err)
    }
  }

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
            {task.status === "running" && (
              <Button size="sm" variant="destructive" onClick={handleStop}>
                <Square className="mr-1 h-3 w-3" />
                中断
              </Button>
            )}
            <Button size="sm" variant="outline">
              <Download className="h-3 w-3" />
            </Button>
          </div>
        </div>
        <div className="flex gap-4 text-xs text-muted-foreground">
          <span>Tokens: {task.input_tokens + task.output_tokens}</span>
          <span>成本: ${task.cost_usd.toFixed(4)}</span>
          {task.started_at && (
            <span>
              开始: {new Date(task.started_at).toLocaleTimeString("zh-CN")}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden p-0">
        <ScrollArea className="h-full" ref={scrollRef}>
          <div className="space-y-0.5 p-4 font-mono text-xs">
            {logs.length === 0 ? (
              <p className="text-muted-foreground">等待日志输出...</p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={`whitespace-pre-wrap break-all ${logTypeStyles[log.log_type] || ""}`}
                >
                  <span className="mr-2 text-muted-foreground opacity-50">
                    {new Date(log.created_at).toLocaleTimeString("zh-CN")}
                  </span>
                  {logTypeLabels[log.log_type]}
                  {log.content}
                </div>
              ))
            )}
            {isStreaming && (
              <div className="animate-pulse text-muted-foreground">▌</div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
