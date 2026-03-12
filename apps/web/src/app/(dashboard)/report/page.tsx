"use client"

import { useEffect, useState } from "react"
import { ReportGenerator } from "@/components/report/report-generator"
import { ReportViewer } from "@/components/report/report-viewer"
import type { Report } from "@/types/database"

export default function ReportPage() {
  const [reports, setReports] = useState<Report[]>([])
  const [selectedReport, setSelectedReport] = useState<Report | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

  useEffect(() => {
    fetchReports()
  }, [])

  async function fetchReports() {
    try {
      const res = await fetch("/api/reports")
      const data = await res.json()
      setReports(data.reports || [])
    } catch (err) {
      console.error("获取报告列表失败:", err)
    }
  }

  async function handleGenerate(type: string) {
    setIsGenerating(true)
    try {
      const res = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      })
      const data = await res.json()
      setSelectedReport(data.report)
      fetchReports()
    } catch (err) {
      console.error("生成报告失败:", err)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">经营汇报</h1>
        <p className="text-muted-foreground">
          自动生成包含成本和进展的经营简报
        </p>
      </div>

      <ReportGenerator onGenerate={handleGenerate} isLoading={isGenerating} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-1">
          <h2 className="text-lg font-semibold">历史报告</h2>
          {reports.map((report) => (
            <button
              key={report.id}
              onClick={() => setSelectedReport(report)}
              className="w-full rounded-lg border p-3 text-left text-sm hover:bg-muted transition-colors"
            >
              <p className="font-medium">{report.title}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(report.created_at).toLocaleDateString("zh-CN")}
              </p>
            </button>
          ))}
          {reports.length === 0 && (
            <p className="text-sm text-muted-foreground">暂无历史报告</p>
          )}
        </div>

        <div className="lg:col-span-2">
          {selectedReport ? (
            <ReportViewer report={selectedReport} />
          ) : (
            <div className="flex h-96 items-center justify-center rounded-lg border border-dashed">
              <p className="text-muted-foreground">选择或生成一份报告查看</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
