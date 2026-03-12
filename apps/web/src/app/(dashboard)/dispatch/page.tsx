"use client"

import { useState } from "react"
import { GoalInput } from "@/components/dispatch/goal-input"
import { TaskTree } from "@/components/dispatch/task-tree"
import type { Goal, Task } from "@/types/database"

export default function DispatchPage() {
  const [currentGoal, setCurrentGoal] = useState<Goal | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [isDecomposing, setIsDecomposing] = useState(false)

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
    } catch (err) {
      console.error("目标分解失败:", err)
    } finally {
      setIsDecomposing(false)
    }
  }

  async function handleConfirmExecution() {
    if (!currentGoal) return
    try {
      await fetch(`/api/goals/${currentGoal.id}/execute`, {
        method: "POST",
      })
      setCurrentGoal((prev) => prev ? { ...prev, status: "running" } : null)
    } catch (err) {
      console.error("启动执行失败:", err)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">大管家调度台</h1>
        <p className="text-muted-foreground">
          输入你的目标，大管家会自动分解任务并分配给合适的数字员工
        </p>
      </div>

      <GoalInput onSubmit={handleSubmitGoal} isLoading={isDecomposing} />

      {currentGoal && (
        <TaskTree
          goal={currentGoal}
          tasks={tasks}
          onConfirm={handleConfirmExecution}
        />
      )}
    </div>
  )
}
