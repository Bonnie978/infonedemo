"use client"

import dynamic from "next/dynamic"
import { FileText } from "lucide-react"

const MDEditor = dynamic(() => import("@uiw/react-md-editor"), { ssr: false })

interface EditorPanelProps {
  content: string
  filename: string
  readOnly: boolean
  onChange: (content: string) => void
}

export function EditorPanel({ content, filename, readOnly, onChange }: EditorPanelProps) {
  if (!content && !filename) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <div className="text-center">
          <FileText className="mx-auto mb-2 h-10 w-10 opacity-30" />
          <p className="text-sm">等待员工生成文档...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {/* 文件名栏 */}
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="text-xs font-medium">{filename || "未命名文档"}</span>
        {readOnly && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            只读
          </span>
        )}
      </div>

      {/* 编辑器 */}
      <div className="flex-1 overflow-hidden" data-color-mode="light">
        <MDEditor
          value={content}
          onChange={(val) => onChange(val || "")}
          preview={readOnly ? "preview" : "live"}
          hideToolbar={readOnly}
          height="100%"
          style={{ height: "100%" }}
          visibleDragbar={false}
        />
      </div>
    </div>
  )
}
