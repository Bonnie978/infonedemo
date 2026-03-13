import type { Task } from '@/types/database'

// ------ DAG Scheduler ------
// Topological sort with layer-based parallel scheduling.
// Same concept as Ants Queen's decompose → dispatch → aggregate flow.

export interface ScheduleLayer {
  index: number
  tasks: Task[]
}

export function buildSchedule(tasks: Task[]): ScheduleLayer[] {
  const taskMap = new Map(tasks.map((t) => [t.id, t]))
  const inDegree = new Map<string, number>()
  const adjList = new Map<string, string[]>()

  for (const task of tasks) {
    inDegree.set(task.id, 0)
    adjList.set(task.id, [])
  }

  for (const task of tasks) {
    for (const depId of task.dependencies || []) {
      if (taskMap.has(depId)) {
        inDegree.set(task.id, (inDegree.get(task.id) || 0) + 1)
        adjList.get(depId)?.push(task.id)
      }
    }
  }

  const layers: ScheduleLayer[] = []
  let queue = tasks.filter((t) => (inDegree.get(t.id) || 0) === 0)
  let layerIndex = 0

  while (queue.length > 0) {
    layers.push({ index: layerIndex++, tasks: queue })

    const nextQueue: Task[] = []
    for (const task of queue) {
      for (const nextId of adjList.get(task.id) || []) {
        const newDegree = (inDegree.get(nextId) || 1) - 1
        inDegree.set(nextId, newDegree)
        if (newDegree === 0) {
          const nextTask = taskMap.get(nextId)
          if (nextTask) nextQueue.push(nextTask)
        }
      }
    }
    queue = nextQueue
  }

  return layers
}

export function validateDAG(tasks: Task[]): { valid: boolean; error?: string } {
  const layers = buildSchedule(tasks)
  const scheduledCount = layers.reduce((sum, l) => sum + l.tasks.length, 0)

  if (scheduledCount < tasks.length) {
    return { valid: false, error: '任务依赖关系存在循环' }
  }
  return { valid: true }
}
