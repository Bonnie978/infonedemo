"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DollarSign, Zap, ArrowUpDown } from "lucide-react"

interface CostSummary {
  total_cost_usd: number
  total_input_tokens: number
  total_output_tokens: number
  by_model: { model: string; cost_usd: number; count: number }[]
  by_worker: { worker_name: string; cost_usd: number; tasks_count: number }[]
  daily: { date: string; cost_usd: number }[]
}

interface CostOverviewProps {
  summary: CostSummary | null
}

export function CostOverview({ summary }: CostOverviewProps) {
  const totalTokens = (summary?.total_input_tokens || 0) + (summary?.total_output_tokens || 0)

  const cards = [
    {
      title: "总成本",
      value: `$${(summary?.total_cost_usd || 0).toFixed(4)}`,
      icon: DollarSign,
      description: "所有任务累计",
    },
    {
      title: "总 Token",
      value: totalTokens.toLocaleString(),
      icon: Zap,
      description: `输入 ${(summary?.total_input_tokens || 0).toLocaleString()} / 输出 ${(summary?.total_output_tokens || 0).toLocaleString()}`,
    },
    {
      title: "模型使用",
      value: `${summary?.by_model?.length || 0} 种`,
      icon: ArrowUpDown,
      description: summary?.by_model?.[0]
        ? `最常用: ${summary.by_model[0].model}`
        : "暂无数据",
    },
  ]

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {cards.map((card) => (
        <Card key={card.title}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">{card.title}</CardTitle>
            <card.icon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{card.value}</div>
            <p className="text-xs text-muted-foreground">{card.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
