"use client"

import { useEffect, useState } from "react"
import { CostOverview } from "@/components/cost/cost-overview"
import { CostChart } from "@/components/cost/cost-chart"
import { CostRanking } from "@/components/cost/cost-ranking"

interface CostSummary {
  total_cost_usd: number
  total_input_tokens: number
  total_output_tokens: number
  by_model: { model: string; cost_usd: number; count: number }[]
  by_worker: { worker_name: string; cost_usd: number; tasks_count: number }[]
  daily: { date: string; cost_usd: number }[]
}

export default function CostPage() {
  const [summary, setSummary] = useState<CostSummary | null>(null)

  useEffect(() => {
    fetchCostSummary()
  }, [])

  async function fetchCostSummary() {
    try {
      const res = await fetch("/api/cost/summary")
      const data = await res.json()
      setSummary(data)
    } catch (err) {
      console.error("获取成本数据失败:", err)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">成本控制台</h1>
        <p className="text-muted-foreground">
          监控 Token 消耗、成本趋势和预警管理
        </p>
      </div>

      <CostOverview summary={summary} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CostChart daily={summary?.daily || []} />
        <CostRanking byWorker={summary?.by_worker || []} />
      </div>
    </div>
  )
}
