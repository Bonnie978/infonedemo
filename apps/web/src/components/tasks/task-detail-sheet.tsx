"use client"

import { WorkspaceDialog } from "@/components/workspace/workspace-dialog"
import type { Task } from "@/types/database"

interface TaskDetailSheetProps {
  task: Task | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * 任务详情面板 - 现在使用全屏工作台 Dialog（含左右分栏）替代原先的 Sheet
 * 保持接口不变，调用方无需修改
 */
export function TaskDetailSheet({ task, open, onOpenChange }: TaskDetailSheetProps) {
  return (
    <WorkspaceDialog task={task} open={open} onOpenChange={onOpenChange} />
  )
}
