"use client"

import { useState, useEffect } from "react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { BrowserPanel } from "./browser-panel"
import { EditorPanel } from "./editor-panel"
import { Globe, FileText } from "lucide-react"
import type { TaskLog } from "@/types/database"

export interface ArtifactEvent {
  tool: "browser" | "editor"
  url?: string
  title?: string
  filename?: string
  content?: string
}

interface ToolPanelProps {
  artifacts: ArtifactEvent[]
  taskStatus: string
}

export function ToolPanel({ artifacts, taskStatus }: ToolPanelProps) {
  const [activeTab, setActiveTab] = useState<string>("browser")
  const [browserUrl, setBrowserUrl] = useState("")
  const [editorContent, setEditorContent] = useState("")
  const [editorFilename, setEditorFilename] = useState("")

  // 响应新的 artifact 事件
  useEffect(() => {
    if (artifacts.length === 0) return
    const latest = artifacts[artifacts.length - 1]

    if (latest.tool === "browser" && latest.url) {
      setBrowserUrl(latest.url)
      setActiveTab("browser")
    } else if (latest.tool === "editor") {
      if (latest.content) setEditorContent(latest.content)
      if (latest.filename) setEditorFilename(latest.filename)
      setActiveTab("editor")
    }
  }, [artifacts])

  const isRunning = taskStatus === "running"

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-full flex-col">
      <div className="border-b px-3">
        <TabsList variant="line" className="h-9">
          <TabsTrigger value="browser" className="gap-1.5 text-xs">
            <Globe className="h-3.5 w-3.5" />
            浏览器
          </TabsTrigger>
          <TabsTrigger value="editor" className="gap-1.5 text-xs">
            <FileText className="h-3.5 w-3.5" />
            文档
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="browser" className="flex-1 overflow-hidden">
        <BrowserPanel url={browserUrl} />
      </TabsContent>
      <TabsContent value="editor" className="flex-1 overflow-hidden">
        <EditorPanel
          content={editorContent}
          filename={editorFilename}
          readOnly={isRunning}
          onChange={setEditorContent}
        />
      </TabsContent>
    </Tabs>
  )
}

/** 从 TaskLog 的 metadata 中解析 ArtifactEvent */
export function parseArtifactFromLog(log: TaskLog): ArtifactEvent | null {
  if (log.log_type !== "artifact" || !log.metadata?.tool) return null

  const meta = log.metadata
  if (meta.tool === "browser") {
    return { tool: "browser", url: meta.url as string, title: meta.title as string }
  }
  if (meta.tool === "editor") {
    return {
      tool: "editor",
      filename: meta.filename as string,
      content: meta.content as string,
    }
  }
  return null
}
