"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Copy, Check } from "lucide-react"
import { useState } from "react"
import type { Report } from "@/types/database"

interface ReportViewerProps {
  report: Report
}

export function ReportViewer({ report }: ReportViewerProps) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    if (!report.content_md) return
    await navigator.clipboard.writeText(report.content_md)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const typeLabels: Record<string, string> = {
    daily: "日报",
    weekly: "周报",
    monthly: "月报",
    custom: "自定义",
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <CardTitle>{report.title}</CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{typeLabels[report.report_type]}</Badge>
              <span className="text-xs text-muted-foreground">
                {new Date(report.period_start).toLocaleDateString("zh-CN")} ~{" "}
                {new Date(report.period_end).toLocaleDateString("zh-CN")}
              </span>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={handleCopy}>
            {copied ? (
              <Check className="mr-1 h-3 w-3" />
            ) : (
              <Copy className="mr-1 h-3 w-3" />
            )}
            {copied ? "已复制" : "复制"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="prose prose-sm max-w-none dark:prose-invert">
          {report.content_md ? (
            <div className="whitespace-pre-wrap">{report.content_md}</div>
          ) : (
            <p className="text-muted-foreground">报告内容为空</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
