"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FileBarChart, Loader2 } from "lucide-react"
import { useState } from "react"

interface ReportGeneratorProps {
  onGenerate: (type: string) => void
  isLoading: boolean
}

export function ReportGenerator({ onGenerate, isLoading }: ReportGeneratorProps) {
  const [type, setType] = useState("daily")

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span>📊</span>
          生成经营简报
        </CardTitle>
      </CardHeader>
      <CardContent className="flex items-end gap-4">
        <div className="flex-1 space-y-2">
          <label className="text-sm font-medium">报告类型</label>
          <Select value={type} onValueChange={(val) => { if (val) setType(val) }}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">日报</SelectItem>
              <SelectItem value="weekly">周报</SelectItem>
              <SelectItem value="monthly">月报</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => onGenerate(type)} disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              生成中...
            </>
          ) : (
            <>
              <FileBarChart className="mr-2 h-4 w-4" />
              生成报告
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
