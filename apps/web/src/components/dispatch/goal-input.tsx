"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Send, Loader2, Crown } from "lucide-react"

interface GoalInputProps {
  onSubmit: (input: string) => void
  isLoading: boolean
}

export function GoalInput({ onSubmit, isLoading }: GoalInputProps) {
  const [input, setInput] = useState("")

  function handleSubmit() {
    if (!input.trim() || isLoading) return
    onSubmit(input.trim())
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Crown className="h-5 w-5 text-amber-500" />
          告诉 Queen 你的目标
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Queen 将通过 AIP 协议分解目标，调度 Worker Agent 并行执行
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <Textarea
          placeholder="例如：帮我调研中国新能源汽车市场现状，整理成一份分析报告，并给出投资建议..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={4}
          className="resize-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              handleSubmit()
            }
          }}
        />
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Ctrl/Cmd + Enter 发送 | POST /api/instruction
          </p>
          <Button onClick={handleSubmit} disabled={!input.trim() || isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Queen 分解中...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                提交目标
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
