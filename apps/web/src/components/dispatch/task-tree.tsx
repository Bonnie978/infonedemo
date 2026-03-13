"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CheckCircle,
  Circle,
  Play,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Clock,
  AlertTriangle,
} from "lucide-react"
import type { Goal, Task } from "@/types/database"

interface TaskTreeProps {
  goal: Goal
  tasks: Task[]
  onConfirm: () => void
  onApprove?: (taskId: string) => void
  onDeny?: (taskId: string) => void
}

const statusConfig: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pending: { label: "待执行", variant: "outline" },
  queued: { label: "排队中", variant: "secondary" },
  running: { label: "执行中", variant: "default" },
  working: { label: "执行中", variant: "default" },
  submitted: { label: "已提交", variant: "secondary" },
  completed: { label: "已完成", variant: "secondary" },
  failed: { label: "失败", variant: "destructive" },
  cancelled: { label: "已取消", variant: "outline" },
  canceled: { label: "已取消", variant: "outline" },
  paused: { label: "已暂停", variant: "outline" },
  input_required: { label: "等待输入", variant: "default" },
}

function TaskNode({
  task,
  level = 0,
  onApprove,
  onDeny,
}: {
  task: Task
  level?: number
  onApprove?: (taskId: string) => void
  onDeny?: (taskId: string) => void
}) {
  const config = statusConfig[task.status] || statusConfig.pending
  const isCompleted = task.status === "completed"
  const needsApproval =
    task.requires_approval && task.approval_state === "pending"

  return (
    <div
      className="flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
      style={{ marginLeft: level * 24 }}
    >
      {isCompleted ? (
        <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
      ) : needsApproval ? (
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
      ) : (
        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      )}
      <div className="flex-1 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm">{task.title}</span>
          <Badge variant={config.variant} className="text-xs">
            {config.label}
          </Badge>
          {needsApproval && (
            <Badge
              variant="outline"
              className="text-xs border-amber-500 text-amber-600"
            >
              <ShieldAlert className="mr-1 h-3 w-3" />
              需要审批
            </Badge>
          )}
          {task.approval_state === "approved" && (
            <Badge
              variant="outline"
              className="text-xs border-green-500 text-green-600"
            >
              <ShieldCheck className="mr-1 h-3 w-3" />
              已批准
            </Badge>
          )}
          {task.status === "input_required" && (
            <Badge variant="default" className="text-xs bg-blue-500">
              <Clock className="mr-1 h-3 w-3" />
              等待人工输入
            </Badge>
          )}
        </div>
        {task.description && (
          <p className="text-xs text-muted-foreground">{task.description}</p>
        )}
        <div className="flex items-center gap-3 flex-wrap">
          {task.worker_type && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <span>{task.worker_type.avatar}</span>
              <span>{task.worker_type.name}</span>
            </span>
          )}
          {task.agent_id && (
            <span className="text-xs text-muted-foreground font-mono">
              @{task.agent_id}
            </span>
          )}
          {task.estimated_budget_usd != null && (
            <span className="text-xs text-muted-foreground">
              ~${task.estimated_budget_usd}
            </span>
          )}
          {task.trace_id && (
            <span
              className="text-[10px] text-muted-foreground/50 font-mono truncate max-w-[120px]"
              title={task.trace_id}
            >
              {task.trace_id.slice(0, 16)}...
            </span>
          )}
        </div>

        {/* Approval actions */}
        {needsApproval && onApprove && onDeny && (
          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs border-green-500 text-green-600 hover:bg-green-50"
              onClick={() => onApprove(task.id)}
            >
              <ShieldCheck className="mr-1 h-3 w-3" />
              批准
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs border-red-500 text-red-600 hover:bg-red-50"
              onClick={() => onDeny(task.id)}
            >
              <AlertTriangle className="mr-1 h-3 w-3" />
              拒绝
            </Button>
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

export function TaskTree({ goal, tasks, onConfirm, onApprove, onDeny }: TaskTreeProps) {
  const parentTasks = tasks.filter((t) => !t.parent_task_id)
  const isReady = goal.status === "ready"
  const isRunning = goal.status === "running"
  const needsApproval = goal.status === "approval_required"

  const pendingApprovals = tasks.filter(
    (t) => t.requires_approval && t.approval_state === "pending"
  )

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <span>📋</span>
            任务分解结果
          </CardTitle>
          <div className="flex items-center gap-2">
            {goal.trace_id && (
              <Badge variant="outline" className="text-[10px] font-mono">
                trace: {goal.trace_id.slice(0, 12)}...
              </Badge>
            )}
            <Badge variant={isRunning ? "default" : "secondary"}>
              共 {tasks.length} 个任务
            </Badge>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          目标: {goal.original_input}
        </p>
        {needsApproval && (
          <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 rounded-md px-3 py-2">
            <ShieldAlert className="h-4 w-4" />
            有 {pendingApprovals.length} 个任务需要审批后才能执行
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {parentTasks.map((task) => {
          const children = tasks.filter((t) => t.parent_task_id === task.id)
          return (
            <div key={task.id} className="space-y-2">
              <TaskNode
                task={task}
                onApprove={onApprove}
                onDeny={onDeny}
              />
              {children.map((child) => (
                <TaskNode
                  key={child.id}
                  task={child}
                  level={1}
                  onApprove={onApprove}
                  onDeny={onDeny}
                />
              ))}
            </div>
          )
        })}

        {(isReady || needsApproval) && (
          <div className="flex justify-end pt-4">
            <Button
              onClick={onConfirm}
              size="lg"
              disabled={needsApproval && pendingApprovals.length > 0}
            >
              <Play className="mr-2 h-4 w-4" />
              {needsApproval ? "请先完成审批" : "确认执行"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
