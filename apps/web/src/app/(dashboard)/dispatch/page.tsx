"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { GoalInput } from "@/components/dispatch/goal-input"
import { TaskTree } from "@/components/dispatch/task-tree"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CheckCircle,
  Circle,
  Clock,
  Crown,
  ChevronRight,
  XCircle,
  Activity,
  History,
} from "lucide-react"
import type { Goal, Task } from "@/types/database"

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
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}分钟前`
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}小时前`
  return `${Math.floor(diff / 86400_000)}天前`
}

export default function DispatchPage() {
  const router = useRouter()
  const [currentGoal, setCurrentGoal] = useState<Goal | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [isDecomposing, setIsDecomposing] = useState(false)
  const [recentGoals, setRecentGoals] = useState<Goal[]>([])

  const fetchRecentGoals = useCallback(async () => {
    try {
      const res = await fetch("/api/goals")
      if (res.ok) {
        const data = await res.json()
        setRecentGoals(data.goals || [])
      }
    } catch { /* noop */ }
  }, [])

  useEffect(() => {
    fetchRecentGoals()
  }, [fetchRecentGoals])

  async function handleSubmitGoal(input: string) {
    setIsDecomposing(true)
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
      })
      const data = await res.json()
      setCurrentGoal(data.goal)
      setTasks(data.tasks || [])
      fetchRecentGoals()
    } catch (err) {
      console.error("目标分解失败:", err)
    } finally {
      setIsDecomposing(false)
    }
  }

  async function handleConfirmExecution() {
    if (!currentGoal) return
    try {
      const res = await fetch(`/api/goals/${currentGoal.id}/execute`, {
        method: "POST",
      })
      const data = await res.json()
      if (data.success) {
        setCurrentGoal((prev) => (prev ? { ...prev, status: "running" } : null))
        fetchRecentGoals()
      }
    } catch (err) {
      console.error("启动执行失败:", err)
    }
  }

  async function handleApprove(taskId: string) {
    try {
      await fetch(`/api/tasks/${taskId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      })
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, approval_state: "approved" as const } : t
        )
      )
      const remaining = tasks.filter(
        (t) => t.id !== taskId && t.requires_approval && t.approval_state === "pending"
      )
      if (remaining.length === 0 && currentGoal?.status === "approval_required") {
        setCurrentGoal((prev) => (prev ? { ...prev, status: "ready" } : null))
      }
    } catch (err) {
      console.error("审批失败:", err)
    }
  }

  async function handleDeny(taskId: string) {
    try {
      await fetch(`/api/tasks/${taskId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deny" }),
      })
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, approval_state: "denied" as const } : t
        )
      )
    } catch (err) {
      console.error("拒绝失败:", err)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Crown className="h-5 w-5 text-amber-500" />
          Queen 调度台
        </h1>
        <p className="text-muted-foreground text-sm">
          输入目标，Queen 通过 AIP 协议将任务分解并分配给 Worker Agent
        </p>
      </div>

      <GoalInput onSubmit={handleSubmitGoal} isLoading={isDecomposing} />

      {currentGoal && (
        <>
          <TaskTree
            goal={currentGoal}
            tasks={tasks}
            onConfirm={handleConfirmExecution}
            onApprove={handleApprove}
            onDeny={handleDeny}
          />
          {currentGoal.trace_id && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push(`/dispatch/${currentGoal.id}`)}
              >
                查看完整 Trace
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </>
      )}

      {/* Recent goals */}
      {recentGoals.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              历史目标
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {recentGoals.slice(0, 10).map((g) => {
              const meta = STATUS_META[g.status] || STATUS_META.pending
              const StatusIcon = meta.icon
              return (
                <div
                  key={g.id}
                  className="group flex items-center gap-3 rounded-md px-3 py-2 transition-colors hover:bg-muted/50 cursor-pointer"
                  onClick={() => router.push(`/dispatch/${g.id}`)}
                >
                  <StatusIcon className={`h-4 w-4 shrink-0 ${meta.color}`} />
                  <span className="text-sm truncate flex-1">
                    {g.original_input}
                  </span>
                  <Badge variant="outline" className={`text-[10px] shrink-0 ${meta.color}`}>
                    {meta.label}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground/50 shrink-0">
                    {relativeTime(g.created_at)}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
