import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'
import { decomposeGoal } from '@/lib/dispatch/goal-decomposer'

// POST /api/goals — 创建目标并分解任务
export async function POST(request: NextRequest) {
  try {
    const { input } = await request.json()

    if (!input || typeof input !== 'string') {
      return NextResponse.json({ error: '请输入目标描述' }, { status: 400 })
    }

    const supabase = createAdminSupabase()

    // 创建目标记录
    const { data: goal, error } = await supabase
      .from('goals')
      .insert({ original_input: input, status: 'pending' })
      .select('*')
      .single()

    if (error || !goal) {
      return NextResponse.json({ error: '创建目标失败' }, { status: 500 })
    }

    // 调用大管家分解
    const { tasks } = await decomposeGoal(goal.id, input)

    // 重新获取最新目标状态
    const { data: updatedGoal } = await supabase
      .from('goals')
      .select('*')
      .eq('id', goal.id)
      .single()

    return NextResponse.json({ goal: updatedGoal, tasks })
  } catch (err) {
    console.error('目标创建失败:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '目标创建失败' },
      { status: 500 }
    )
  }
}

// GET /api/goals — 获取目标列表
export async function GET() {
  try {
    const supabase = createAdminSupabase()
    const { data: goals } = await supabase
      .from('goals')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    return NextResponse.json({ goals: goals || [] })
  } catch {
    return NextResponse.json({ error: '获取目标失败' }, { status: 500 })
  }
}
