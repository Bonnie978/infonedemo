"use client"

import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Circle } from "lucide-react"

interface ColonyStatus {
  active_tasks: number
  total_capacity: number
  available_capacity: number
  workers: { agent_id: string; status: string }[]
}

export function ColonyStatusBadge() {
  const [status, setStatus] = useState<ColonyStatus | null>(null)

  useEffect(() => {
    async function fetchStatus() {
      try {
        const res = await fetch("/api/status?scope=colony")
        if (res.ok) {
          setStatus(await res.json())
        }
      } catch { /* ignore */ }
    }
    fetchStatus()
    const interval = setInterval(fetchStatus, 15000)
    return () => clearInterval(interval)
  }, [])

  if (!status) return null

  const busyWorkers = status.workers.filter((w) => w.status === "busy").length
  const totalWorkers = status.workers.length

  return (
    <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
      <Circle
        className={`h-2 w-2 shrink-0 fill-current ${
          busyWorkers > 0 ? "text-amber-500" : "text-green-500"
        }`}
      />
      <div className="flex-1">
        <span className="font-medium">Colony</span>
        <span className="text-muted-foreground ml-1">
          {busyWorkers}/{totalWorkers} busy
        </span>
      </div>
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
        {status.available_capacity} free
      </Badge>
    </div>
  )
}
