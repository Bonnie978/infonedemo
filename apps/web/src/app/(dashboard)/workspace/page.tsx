"use client"

import { useEffect, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { RefreshCw } from "lucide-react"
import { WorkspaceDialog } from "@/components/workspace/workspace-dialog"
import type { Task } from "@/types/database"

export default function WorkspacePage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const fetchActiveTasks = useCallback(async () => {
    try {
      const res = await fetch("/api/goals")
      const data = await res.json()
      // 从所有 goal 中提取最近的任务（running 优先）
      const allTasks: Task[] = []
      for (const goal of data.goals || []) {
        if (goal.id) {
          const taskRes = await fetch(`/api/goals/${goal.id}`)
          const taskData = await taskRes.json()
          const goalTasks = taskData.tasks || []
          allTasks.push(...goalTasks)
        }
      }
      // 按状态排序：running > pending > completed > failed
      const statusOrder: Record<string, number> = { running: 0, pending: 1, queued: 2, paused: 3, completed: 4, failed: 5, cancelled: 6 }
      allTasks.sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9))
      setTasks(allTasks.slice(0, 20))
    } catch (err) {
      console.error("获取任务失败:", err)
    }
  }, [])

  useEffect(() => {
    fetchActiveTasks()
    const interval = setInterval(fetchActiveTasks, 10000)
    return () => clearInterval(interval)
  }, [fetchActiveTasks])

  function handleSelectTask(task: Task) {
    setSelectedTask(task)
    setDialogOpen(true)
  }

  const statusLabel: Record<string, string> = {
    running: "执行中",
    pending: "等待中",
    queued: "排队中",
    completed: "已完成",
    failed: "失败",
    paused: "已暂停",
    cancelled: "已取消",
  }

  const statusVariant = (status: string) => {
    if (status === "completed") return "secondary" as const
    if (status === "failed") return "destructive" as const
    if (status === "running") return "default" as const
    return "outline" as const
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">工作台</h1>
          <p className="text-muted-foreground">
            查看员工工作进度，包含实时日志、浏览器和文档面板
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchActiveTasks}>
          <RefreshCw className="mr-1 h-3 w-3" />
          刷新
        </Button>
      </div>

      <div className="space-y-2">
        {tasks.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed">
            <p className="text-muted-foreground">暂无任务，请在调度台创建目标</p>
          </div>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              className="flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-colors hover:bg-muted/50"
              onClick={() => handleSelectTask(task)}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{task.title}</p>
                <p className="text-xs text-muted-foreground">
                  {task.worker_type?.name || "未分配"} · ${(task.cost_usd || 0).toFixed(4)}
                </p>
              </div>
              <Badge variant={statusVariant(task.status)}>
                {statusLabel[task.status] || task.status}
              </Badge>
            </div>
          ))
        )}
      </div>

      <WorkspaceDialog
        task={selectedTask}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  )
}
