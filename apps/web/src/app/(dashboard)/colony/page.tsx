"use client"

import { useEffect, useState, useCallback } from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Crown, Bot, Cpu, Zap, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

interface AIPSkill {
  id: string
  name: string
  description: string
  tags: string[]
}

interface AgentCard {
  agent_id: string
  role: string
  namespace: string
  presentation: {
    display_name: string
    tagline: string
    color?: string
    categories: string[]
  }
  skills: AIPSkill[]
  engine: string
  model: string
  status: string
  current_task_id?: string | null
  total_tasks_completed?: number
}

interface ColonyStatus {
  queen: AgentCard
  workers: AgentCard[]
  active_tasks: number
  total_capacity: number
  available_capacity: number
  topology: { agent_id: string; role: string; children: { agent_id: string; role: string }[] }[]
}

function AgentCardUI({ agent, isQueen = false }: { agent: AgentCard; isQueen?: boolean }) {
  const statusColors: Record<string, string> = {
    idle: "bg-green-500",
    busy: "bg-amber-500",
    paused: "bg-gray-400",
    error: "bg-red-500",
    offline: "bg-gray-300",
  }

  return (
    <Card className="relative overflow-hidden">
      <div
        className="absolute top-0 left-0 w-full h-1"
        style={{ backgroundColor: agent.presentation.color || "#3B82F6" }}
      />
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {isQueen ? (
              <Crown className="h-5 w-5 text-amber-500" />
            ) : (
              <Bot className="h-5 w-5 text-blue-500" />
            )}
            <CardTitle className="text-base">
              {agent.presentation.display_name}
            </CardTitle>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${statusColors[agent.status] || statusColors.offline}`}
            />
            <Badge variant="outline" className="text-xs">
              {agent.status}
            </Badge>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {agent.presentation.tagline}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Agent metadata */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-1 text-muted-foreground">
            <Cpu className="h-3 w-3" />
            <span className="font-mono">{agent.engine}</span>
          </div>
          <div className="flex items-center gap-1 text-muted-foreground">
            <Zap className="h-3 w-3" />
            <span className="font-mono truncate" title={agent.model}>
              {agent.model}
            </span>
          </div>
        </div>

        {/* Agent ID */}
        <div className="text-xs">
          <span className="text-muted-foreground">agent_id: </span>
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
            {agent.agent_id}
          </code>
        </div>

        {/* Skills */}
        <div>
          <p className="text-xs font-medium mb-1.5">Skills ({agent.skills.length})</p>
          <div className="flex flex-wrap gap-1">
            {agent.skills.map((skill) => (
              <Badge
                key={skill.id}
                variant="secondary"
                className="text-[10px] px-1.5 py-0"
                title={skill.description}
              >
                {skill.name}
              </Badge>
            ))}
          </div>
        </div>

        {/* Categories */}
        <div className="flex flex-wrap gap-1">
          {agent.presentation.categories.map((cat) => (
            <span
              key={cat}
              className="text-[10px] text-muted-foreground bg-muted rounded px-1.5 py-0.5"
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Stats */}
        {agent.total_tasks_completed !== undefined && (
          <div className="text-xs text-muted-foreground border-t pt-2">
            已完成 {agent.total_tasks_completed} 个任务
            {agent.current_task_id && (
              <span className="ml-2 text-amber-600">
                (当前: {agent.current_task_id.slice(0, 8)}...)
              </span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function ColonyPage() {
  const [colony, setColony] = useState<ColonyStatus | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchColony = useCallback(async () => {
    try {
      const res = await fetch("/api/status?scope=colony")
      if (res.ok) {
        setColony(await res.json())
      }
    } catch (err) {
      console.error("Failed to fetch colony status:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchColony()
    const interval = setInterval(fetchColony, 10000)
    return () => clearInterval(interval)
  }, [fetchColony])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Colony 拓扑</h1>
          <p className="text-muted-foreground">
            AIP Agent 发现与拓扑视图 — GET /api/status?scope=colony
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchColony}>
          <RefreshCw className="mr-2 h-4 w-4" />
          刷新
        </Button>
      </div>

      {loading && <p className="text-muted-foreground">加载中...</p>}

      {colony && (
        <>
          {/* Colony Overview */}
          <div className="grid grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold">{colony.active_tasks}</div>
                <p className="text-xs text-muted-foreground">活跃任务</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold">{colony.total_capacity}</div>
                <p className="text-xs text-muted-foreground">总容量</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold text-green-600">
                  {colony.available_capacity}
                </div>
                <p className="text-xs text-muted-foreground">可用容量</p>
              </CardContent>
            </Card>
          </div>

          {/* Topology visualization */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">拓扑结构</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-center py-4">
                <div className="flex flex-col items-center gap-4">
                  {/* Queen */}
                  <div className="flex items-center gap-2 rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-2">
                    <Crown className="h-4 w-4 text-amber-500" />
                    <span className="font-medium text-sm">{colony.queen.agent_id}</span>
                  </div>

                  {/* Connection lines */}
                  <div className="h-6 w-px bg-border" />

                  {/* Workers */}
                  <div className="flex gap-4">
                    {colony.workers.map((worker) => (
                      <div
                        key={worker.agent_id}
                        className="flex flex-col items-center"
                      >
                        <div className="h-4 w-px bg-border" />
                        <div className="flex items-center gap-2 rounded-lg border px-3 py-1.5">
                          <Bot className="h-3 w-3" />
                          <span className="text-xs font-medium">
                            {worker.agent_id}
                          </span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              worker.status === "busy"
                                ? "bg-amber-500"
                                : "bg-green-500"
                            }`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Agent Cards */}
          <div>
            <h2 className="text-lg font-semibold mb-4">Agent Cards</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <AgentCardUI agent={colony.queen} isQueen />
              {colony.workers.map((worker) => (
                <AgentCardUI key={worker.agent_id} agent={worker} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
