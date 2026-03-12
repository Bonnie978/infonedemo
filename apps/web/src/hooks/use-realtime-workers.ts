"use client"

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Worker } from '@/types/database'

export function useRealtimeWorkers() {
  const [workers, setWorkers] = useState<Worker[]>([])

  useEffect(() => {
    const supabase = createClient()

    // 初始加载
    supabase
      .from('workers')
      .select('*, worker_type:worker_types(*)')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setWorkers(data as Worker[])
      })

    // 实时订阅
    const channel = supabase
      .channel('workers-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workers' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setWorkers((prev) => [payload.new as Worker, ...prev])
          } else if (payload.eventType === 'UPDATE') {
            setWorkers((prev) =>
              prev.map((w) => (w.id === payload.new.id ? { ...w, ...payload.new } : w))
            )
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  return workers
}
