"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle, Circle, Play, ArrowRight } from "lucide-react"
import type { Goal, Task } from "@/types/database"

interface TaskTreeProps {
  goal: Goal
  tasks: Task[]
  onConfirm: () => void
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "待执行", variant: "outline" },
  queued: { label: "排队中", variant: "secondary" },
  running: { label: "执行中", variant: "default" },
  completed: { label: "已完成", variant: "secondary" },
  failed: { label: "失败", variant: "destructive" },
  cancelled: { label: "已取消", variant: "outline" },
  paused: { label: "已暂停", variant: "outline" },
}

function TaskNode({ task, level = 0 }: { task: Task; level?: number }) {
  const config = statusConfig[task.status] || statusConfig.pending
  const isCompleted = task.status === "completed"

  return (
    <div
      className="flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
      style={{ marginLeft: level * 24 }}
    >
      {isCompleted ? (
        <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
      ) : (
        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      )}
      <div className="flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{task.title}</span>
          <Badge variant={config.variant} className="text-xs">
            {config.label}
          </Badge>
        </div>
        {task.description && (
          <p className="text-xs text-muted-foreground">{task.description}</p>
        )}
        {task.worker_type && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>{task.worker_type.avatar}</span>
            <span>{task.worker_type.name}</span>
          </div>
        )}
      </div>
      {task.dependencies && task.dependencies.length > 0 && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowRight className="h-3 w-3" />
          <span>依赖 {task.dependencies.length} 个任务</span>
        </div>
      )}
    </div>
  )
}

export function TaskTree({ goal, tasks, onConfirm }: TaskTreeProps) {
  const parentTasks = tasks.filter((t) => !t.parent_task_id)
  const isReady = goal.status === "ready"
  const isRunning = goal.status === "running"

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <span>📋</span>
            任务分解结果
          </CardTitle>
          <Badge variant={isRunning ? "default" : "secondary"}>
            共 {tasks.length} 个任务
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          目标: {goal.original_input}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {parentTasks.map((task) => {
          const children = tasks.filter((t) => t.parent_task_id === task.id)
          return (
            <div key={task.id} className="space-y-2">
              <TaskNode task={task} />
              {children.map((child) => (
                <TaskNode key={child.id} task={child} level={1} />
              ))}
            </div>
          )
        })}

        {isReady && (
          <div className="flex justify-end pt-4">
            <Button onClick={onConfirm} size="lg">
              <Play className="mr-2 h-4 w-4" />
              确认执行
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
