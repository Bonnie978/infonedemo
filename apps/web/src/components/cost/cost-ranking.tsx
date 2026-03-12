"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"

interface CostRankingProps {
  byWorker: { worker_name: string; cost_usd: number; tasks_count: number }[]
}

export function CostRanking({ byWorker }: CostRankingProps) {
  const maxCost = Math.max(...byWorker.map((w) => w.cost_usd), 0.0001)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">员工成本排行</CardTitle>
      </CardHeader>
      <CardContent>
        {byWorker.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            暂无数据
          </div>
        ) : (
          <div className="space-y-4">
            {byWorker.map((worker, i) => (
              <div key={worker.worker_name} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <span className="text-muted-foreground">#{i + 1}</span>
                    <span className="font-medium">{worker.worker_name}</span>
                  </span>
                  <span className="text-muted-foreground">
                    ${worker.cost_usd.toFixed(4)} · {worker.tasks_count} 任务
                  </span>
                </div>
                <Progress
                  value={(worker.cost_usd / maxCost) * 100}
                  className="h-2"
                />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
