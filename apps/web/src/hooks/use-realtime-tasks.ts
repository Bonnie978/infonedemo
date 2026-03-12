"use client"

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Task } from '@/types/database'

export function useRealtimeTasks(goalId: string) {
  const [tasks, setTasks] = useState<Task[]>([])

  useEffect(() => {
    const supabase = createClient()

    // 初始加载
    supabase
      .from('tasks')
      .select('*, worker_type:worker_types(*)')
      .eq('goal_id', goalId)
      .order('priority', { ascending: true })
      .then(({ data }) => {
        if (data) setTasks(data as Task[])
      })

    // 实时订阅
    const channel = supabase
      .channel(`tasks-${goalId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `goal_id=eq.${goalId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setTasks((prev) => [...prev, payload.new as Task])
          } else if (payload.eventType === 'UPDATE') {
            setTasks((prev) =>
              prev.map((t) => (t.id === payload.new.id ? { ...t, ...payload.new } : t))
            )
          } else if (payload.eventType === 'DELETE') {
            setTasks((prev) => prev.filter((t) => t.id !== payload.old.id))
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [goalId])

  return tasks
}
