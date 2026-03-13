"use client"

import { useEffect, useState, useCallback } from 'react'
import type { Task } from '@/types/database'

export function useRealtimeTasks(goalId: string) {
  const [tasks, setTasks] = useState<Task[]>([])

  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/goals/${goalId}`)
      if (res.ok) {
        const data = await res.json()
        if (data.tasks) setTasks(data.tasks as Task[])
      }
    } catch { /* ignore */ }
  }, [goalId])

  useEffect(() => {
    let active = true

    const run = async () => {
      if (active) await poll()
    }

    run()
    const timer = setInterval(run, 3000)

    return () => { active = false; clearInterval(timer) }
  }, [poll])

  return tasks
}
