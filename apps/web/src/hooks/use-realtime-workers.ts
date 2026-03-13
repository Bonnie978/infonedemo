"use client"

import { useEffect, useState, useCallback } from 'react'
import type { Worker } from '@/types/database'

export function useRealtimeWorkers() {
  const [workers, setWorkers] = useState<Worker[]>([])

  const poll = useCallback(async () => {
    try {
      const res = await fetch('/api/workers')
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data)) setWorkers(data as Worker[])
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    let active = true

    const run = async () => {
      if (active) await poll()
    }

    run()
    const timer = setInterval(run, 3000)

    return () => { active = false; clearInterval(timer) }
  }, [poll])

  return workers
}
