import { query, queryOne, insertRow } from '@/lib/db'
import type { Task, Worker, WorkerType } from '@/types/database'

/**
 * 为任务分配或创建匹配的员工实例
 */
export async function matchWorkerForTask(task: Task): Promise<Worker> {
  if (!task.worker_type_id) {
    throw new Error(`任务 ${task.id} 没有指定员工类型`)
  }

  // 查找空闲的同类型员工
  const idleWorkers = await query(
    'SELECT * FROM workers WHERE worker_type_id = ? AND status = ? LIMIT 1',
    [task.worker_type_id, 'idle']
  )

  if (idleWorkers.length > 0) {
    return idleWorkers[0] as unknown as Worker
  }

  // 没有空闲员工，创建新实例
  const workerType = await queryOne<WorkerType>(
    'SELECT * FROM worker_types WHERE id = ?',
    [task.worker_type_id]
  )

  if (!workerType) {
    throw new Error(`员工类型 ${task.worker_type_id} 不存在`)
  }

  const newWorkerId = await insertRow('workers', {
    worker_type_id: workerType.id,
    name: `${workerType.name} #${Date.now().toString(36).slice(-4)}`,
    status: 'idle',
  })

  const newWorker = await queryOne<Worker>(
    'SELECT * FROM workers WHERE id = ?',
    [newWorkerId]
  )

  if (!newWorker) {
    throw new Error('创建员工实例失败')
  }

  return newWorker
}
