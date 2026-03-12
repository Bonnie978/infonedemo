"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts"

interface CostChartProps {
  daily: { date: string; cost_usd: number }[]
}

export function CostChart({ daily }: CostChartProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">成本趋势</CardTitle>
      </CardHeader>
      <CardContent>
        {daily.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            暂无成本数据
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={daily}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12 }}
                tickFormatter={(v) => v.slice(5)} // 只显示 MM-DD
              />
              <YAxis
                tick={{ fontSize: 12 }}
                tickFormatter={(v) => `$${v}`}
              />
              <Tooltip
                formatter={(value) => [`$${Number(value).toFixed(4)}`, "成本"]}
                labelFormatter={(label) => `日期: ${label}`}
              />
              <Area
                type="monotone"
                dataKey="cost_usd"
                stroke="hsl(var(--primary))"
                fill="hsl(var(--primary))"
                fillOpacity={0.1}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
