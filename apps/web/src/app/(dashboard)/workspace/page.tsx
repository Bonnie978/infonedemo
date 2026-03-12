"use client"

import { useEffect, useState } from "react"
import { WorkerCard } from "@/components/workspace/worker-card"
import { TaskLogViewer } from "@/components/workspace/task-log-viewer"
import type { Worker, Task } from "@/types/database"

export default function WorkspacePage() {
  const [workers, setWorkers] = useState<Worker[]>([])
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)

  useEffect(() => {
    fetchWorkers()
  }, [])

  async function fetchWorkers() {
    try {
      const res = await fetch("/api/workers")
      const data = await res.json()
      setWorkers(data.workers || [])
    } catch (err) {
      console.error("获取员工列表失败:", err)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">员工工作台</h1>
        <p className="text-muted-foreground">
          实时监控数字员工的工作状态和执行日志
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <h2 className="text-lg font-semibold">员工列表</h2>
          {workers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              暂无活跃员工，请先在调度台创建任务
            </p>
          ) : (
            workers.map((worker) => (
              <WorkerCard
                key={worker.id}
                worker={worker}
                onSelectTask={setSelectedTask}
              />
            ))
          )}
        </div>

        <div className="lg:col-span-2">
          {selectedTask ? (
            <TaskLogViewer task={selectedTask} />
          ) : (
            <div className="flex h-96 items-center justify-center rounded-lg border border-dashed">
              <p className="text-muted-foreground">选择一个任务查看执行日志</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
