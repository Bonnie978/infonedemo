"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  Crown,
  MonitorCog,
  DollarSign,
  FileBarChart,
  Network,
  Activity,
  Search,
} from "lucide-react"
import { ColonyStatusBadge } from "@/components/colony-status-badge"

const navItems = [
  {
    title: "Queen 调度台",
    href: "/dispatch",
    icon: Crown,
    description: "目标分解与 AIP 调度",
  },
  {
    title: "Worker 工作台",
    href: "/workspace",
    icon: MonitorCog,
    description: "实时监控 Agent 执行",
  },
  {
    title: "Trace Observatory",
    href: "/trace",
    icon: Search,
    description: "全链路追踪与分析",
  },
  {
    title: "Colony 拓扑",
    href: "/colony",
    icon: Network,
    description: "Agent 发现与拓扑视图",
  },
  {
    title: "成本控制台",
    href: "/cost",
    icon: DollarSign,
    description: "Token 消耗与成本分析",
  },
  {
    title: "经营汇报",
    href: "/report",
    icon: FileBarChart,
    description: "自动生成经营简报",
  },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="flex h-screen w-64 flex-col border-r bg-muted/30">
      <div className="flex h-14 items-center gap-2 border-b px-4">
        <Activity className="h-6 w-6 text-primary" />
        <div className="flex flex-col">
          <span className="text-sm font-semibold leading-tight">Infone</span>
          <span className="text-[10px] text-muted-foreground leading-tight">AIP-powered Agent Colony</span>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <div className="flex flex-col">
                <span className="font-medium">{item.title}</span>
                {!isActive && (
                  <span className="text-xs opacity-70">
                    {item.description}
                  </span>
                )}
              </div>
            </Link>
          )
        })}
      </nav>

      <div className="border-t p-3 space-y-2">
        <ColonyStatusBadge />
        <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          <p className="font-medium">AIP v1.0</p>
          <p>Ants-powered Agent Colony</p>
        </div>
      </div>
    </aside>
  )
}
