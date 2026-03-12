"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Send, Loader2 } from "lucide-react"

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
          <span>🎯</span>
          告诉大管家你的目标
        </CardTitle>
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
            Ctrl/Cmd + Enter 发送
          </p>
          <Button onClick={handleSubmit} disabled={!input.trim() || isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                分解中...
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
