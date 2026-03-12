"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  LayoutDashboard,
  MonitorCog,
  DollarSign,
  FileBarChart,
  Bot,
} from "lucide-react"

const navItems = [
  {
    title: "大管家调度台",
    href: "/dispatch",
    icon: LayoutDashboard,
    description: "目标分解与任务调度",
  },
  {
    title: "员工工作台",
    href: "/workspace",
    icon: MonitorCog,
    description: "实时监控员工执行",
  },
  {
    title: "成本控制台",
    href: "/cost",
    icon: DollarSign,
    description: "Token消耗与成本分析",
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
        <Bot className="h-6 w-6 text-primary" />
        <span className="text-lg font-semibold">数字员工系统</span>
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

      <div className="border-t p-3">
        <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          <p className="font-medium">MVP v0.1</p>
          <p>数字员工工作系统</p>
        </div>
      </div>
    </aside>
  )
}
