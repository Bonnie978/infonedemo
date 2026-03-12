"use client"

import { useState, useCallback } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { TaskLogViewer } from "./task-log-viewer"
import { ToolPanel, parseArtifactFromLog, type ArtifactEvent } from "./tool-panel"
import type { Task, TaskLog } from "@/types/database"

interface WorkspaceDialogProps {
  task: Task | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function WorkspaceDialog({ task, open, onOpenChange }: WorkspaceDialogProps) {
  const [artifacts, setArtifacts] = useState<ArtifactEvent[]>([])

  const handleArtifact = useCallback((log: TaskLog) => {
    const event = parseArtifactFromLog(log)
    if (event) {
      setArtifacts((prev) => [...prev, event])
    }
  }, [])

  // 当任务切换时重置 artifacts
  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        setArtifacts([])
      }
      onOpenChange(open)
    },
    [onOpenChange]
  )

  if (!task) return null

  const workerName = task.worker_type?.name || "未分配"
  const workerAvatar = task.worker_type?.avatar || workerName[0]

  const statusLabel =
    task.status === "completed" ? "已完成" :
    task.status === "running" ? "执行中" :
    task.status === "failed" ? "失败" :
    task.status

  const statusVariant =
    task.status === "completed" ? "secondary" as const :
    task.status === "failed" ? "destructive" as const :
    task.status === "running" ? "default" as const :
    "outline" as const

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-7xl h-[90vh] flex flex-col p-0 gap-0"
        showCloseButton
      >
        {/* 顶部标题栏 */}
        <DialogHeader className="px-4 py-3 border-b shrink-0">
          <DialogTitle className="text-sm font-medium truncate">
            {task.title}
          </DialogTitle>
          <DialogDescription className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <Avatar className="h-5 w-5">
                <AvatarFallback className="text-[10px]">{workerAvatar}</AvatarFallback>
              </Avatar>
              <span className="text-xs">{workerName}</span>
            </span>
            {task.worker && (
              <span className="text-xs text-muted-foreground">({task.worker.name})</span>
            )}
            <Badge variant={statusVariant}>{statusLabel}</Badge>
            <span className="text-xs text-muted-foreground">
              ${(task.cost_usd || 0).toFixed(4)}
            </span>
          </DialogDescription>
        </DialogHeader>

        {/* 左右分栏 */}
        <div className="flex flex-1 overflow-hidden">
          {/* 左侧：行动日志 */}
          <div className="w-1/2 border-r overflow-hidden">
            <TaskLogViewer task={task} embedded onArtifact={handleArtifact} />
          </div>

          {/* 右侧：工具面板 */}
          <div className="w-1/2 overflow-hidden">
            <ToolPanel artifacts={artifacts} taskStatus={task.status} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
