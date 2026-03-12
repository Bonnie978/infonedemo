"use client"

import { useState, useRef } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { RefreshCw, Globe, Loader2 } from "lucide-react"

interface BrowserPanelProps {
  url: string
}

export function BrowserPanel({ url }: BrowserPanelProps) {
  const [loading, setLoading] = useState(false)
  const [inputUrl, setInputUrl] = useState(url)
  const [currentUrl, setCurrentUrl] = useState(url)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  // 同步外部 url 变化
  if (url !== currentUrl && url !== inputUrl) {
    setInputUrl(url)
    setCurrentUrl(url)
    setLoading(true)
  }

  function handleNavigate() {
    let target = inputUrl.trim()
    if (target && !/^https?:\/\//i.test(target)) {
      target = `https://${target}`
      setInputUrl(target)
    }
    setCurrentUrl(target)
    setLoading(true)
  }

  function handleRefresh() {
    if (iframeRef.current) {
      setLoading(true)
      iframeRef.current.src = currentUrl
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* URL 栏 */}
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Input
          value={inputUrl}
          onChange={(e) => setInputUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleNavigate()}
          placeholder="输入网址..."
          className="h-7 text-xs"
        />
        <Button variant="ghost" size="icon-sm" onClick={handleRefresh} disabled={!currentUrl}>
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* iframe 区域 */}
      <div className="relative flex-1">
        {!currentUrl ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <div className="text-center">
              <Globe className="mx-auto mb-2 h-10 w-10 opacity-30" />
              <p className="text-sm">等待员工打开页面...</p>
            </div>
          </div>
        ) : (
          <>
            {loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}
            <iframe
              ref={iframeRef}
              src={currentUrl}
              className="h-full w-full border-0"
              sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
              onLoad={() => setLoading(false)}
              onError={() => setLoading(false)}
            />
          </>
        )}
      </div>
    </div>
  )
}
