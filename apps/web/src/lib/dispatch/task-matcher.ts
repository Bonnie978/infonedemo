import { createAdminSupabase } from '@/lib/supabase/server'
import type { Task, Worker, WorkerType } from '@/types/database'

/**
 * 为任务分配或创建匹配的员工实例
 */
export async function matchWorkerForTask(task: Task): Promise<Worker> {
  const supabase = createAdminSupabase()

  if (!task.worker_type_id) {
    throw new Error(`任务 ${task.id} 没有指定员工类型`)
  }

  // 查找空闲的同类型员工
  const { data: idleWorkers } = await supabase
    .from('workers')
    .select('*')
    .eq('worker_type_id', task.worker_type_id)
    .eq('status', 'idle')
    .limit(1)

  if (idleWorkers && idleWorkers.length > 0) {
    return idleWorkers[0]
  }

  // 没有空闲员工，创建新实例
  const { data: workerType } = await supabase
    .from('worker_types')
    .select('*')
    .eq('id', task.worker_type_id)
    .single()

  if (!workerType) {
    throw new Error(`员工类型 ${task.worker_type_id} 不存在`)
  }

  const wt = workerType as WorkerType
  const { data: newWorker } = await supabase
    .from('workers')
    .insert({
      worker_type_id: wt.id,
      name: `${wt.name} #${Date.now().toString(36).slice(-4)}`,
      status: 'idle',
    })
    .select('*')
    .single()

  if (!newWorker) {
    throw new Error('创建员工实例失败')
  }

  return newWorker as Worker
}
