"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Eye, Pause, DollarSign } from "lucide-react"
import type { Worker, Task } from "@/types/database"

interface WorkerCardProps {
  worker: Worker
  onSelectTask: (task: Task) => void
}

const statusColors: Record<string, string> = {
  idle: "bg-gray-400",
  busy: "bg-green-500 animate-pulse",
  paused: "bg-yellow-500",
  error: "bg-red-500",
  offline: "bg-gray-300",
}

export function WorkerCard({ worker, onSelectTask }: WorkerCardProps) {
  const workerType = worker.worker_type

  async function handlePause() {
    try {
      await fetch(`/api/workers/${worker.id}/pause`, { method: "POST" })
    } catch (err) {
      console.error("暂停员工失败:", err)
    }
  }

  async function handleViewTask() {
    if (!worker.current_task_id) return
    try {
      const res = await fetch(`/api/tasks/${worker.current_task_id}`)
      const data = await res.json()
      onSelectTask(data.task)
    } catch (err) {
      console.error("获取任务详情失败:", err)
    }
  }

  return (
    <Card className="transition-colors hover:bg-muted/30">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
              <span className="text-2xl">{workerType?.avatar || "🤖"}</span>
              <span
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${statusColors[worker.status]}`}
              />
            </div>
            <div>
              <p className="font-medium text-sm">{worker.name}</p>
              <p className="text-xs text-muted-foreground">
                {workerType?.name || "未知类型"}
              </p>
            </div>
          </div>
          <Badge variant={worker.status === "busy" ? "default" : "secondary"} className="text-xs">
            {worker.status === "idle" ? "空闲" : worker.status === "busy" ? "工作中" : worker.status}
          </Badge>
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <DollarSign className="h-3 w-3" />
            <span>${worker.total_cost_usd.toFixed(4)}</span>
          </div>
          <span>完成 {worker.total_tasks_completed} 个任务</span>
        </div>

        {worker.status === "busy" && worker.current_task_id && (
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="outline" className="flex-1" onClick={handleViewTask}>
              <Eye className="mr-1 h-3 w-3" />
              查看日志
            </Button>
            <Button size="sm" variant="outline" onClick={handlePause}>
              <Pause className="h-3 w-3" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
