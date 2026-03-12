import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic()

// POST /api/reports/generate — 生成经营简报
export async function POST(request: NextRequest) {
  try {
    const { type } = await request.json()
    const reportType = type || 'daily'

    const supabase = createAdminSupabase()

    // 计算时间范围
    const now = new Date()
    let periodStart: Date
    switch (reportType) {
      case 'weekly':
        periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        break
      case 'monthly':
        periodStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        break
      default:
        periodStart = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    }

    // 收集数据
    const [goalsResult, tasksResult, costResult, workersResult] = await Promise.all([
      supabase
        .from('goals')
        .select('*')
        .gte('created_at', periodStart.toISOString())
        .order('created_at', { ascending: false }),
      supabase
        .from('tasks')
        .select('*')
        .gte('created_at', periodStart.toISOString()),
      supabase
        .from('cost_records')
        .select('*')
        .gte('created_at', periodStart.toISOString()),
      supabase
        .from('workers')
        .select('*, worker_type:worker_types(name)')
        .order('total_cost_usd', { ascending: false })
        .limit(10),
    ])

    const goals = goalsResult.data || []
    const tasks = tasksResult.data || []
    const costRecords = costResult.data || []
    const workers = workersResult.data || []

    const totalCost = costRecords.reduce((sum, r) => sum + r.cost_usd, 0)
    const totalTasks = tasks.length
    const completedTasks = tasks.filter((t) => t.status === 'completed').length
    const failedTasks = tasks.filter((t) => t.status === 'failed').length

    const typeLabels: Record<string, string> = {
      daily: '日报',
      weekly: '周报',
      monthly: '月报',
    }

    // 调用 Claude 生成报告
    const reportPrompt = `请根据以下数据生成一份简洁的经营${typeLabels[reportType]}，使用 Markdown 格式。

## 数据摘要
- 时间范围: ${periodStart.toLocaleDateString('zh-CN')} ~ ${now.toLocaleDateString('zh-CN')}
- 目标数量: ${goals.length} 个 (完成 ${goals.filter((g) => g.status === 'completed').length} 个)
- 任务总数: ${totalTasks} 个 (完成 ${completedTasks}, 失败 ${failedTasks})
- 总成本: $${totalCost.toFixed(4)}
- 活跃员工: ${workers.length} 个

## 目标详情
${goals.map((g) => `- [${g.status}] ${g.original_input} (成本: $${g.total_cost_usd.toFixed(4)})`).join('\n') || '无'}

## 员工表现
${workers.map((w) => `- ${w.name}: 完成 ${w.total_tasks_completed} 个任务, 成本 $${w.total_cost_usd.toFixed(4)}`).join('\n') || '无'}

请生成包含以下部分的报告:
1. 概述 (2-3句话总结)
2. 核心指标 (表格)
3. 目标完成情况
4. 成本分析
5. 问题与建议`

    const response = await client.messages.create({
      model: 'claude-haiku-4-5',
      max_tokens: 2048,
      messages: [{ role: 'user', content: reportPrompt }],
    })

    const textBlock = response.content.find((b) => b.type === 'text')
    const contentMd = textBlock?.type === 'text' ? textBlock.text : '报告生成失败'

    const title = `数字员工系统${typeLabels[reportType]} - ${now.toLocaleDateString('zh-CN')}`

    // 保存报告
    const { data: report } = await supabase
      .from('reports')
      .insert({
        report_type: reportType,
        title,
        period_start: periodStart.toISOString(),
        period_end: now.toISOString(),
        content_md: contentMd,
        metrics: {
          total_goals: goals.length,
          total_tasks: totalTasks,
          completed_tasks: completedTasks,
          failed_tasks: failedTasks,
          total_cost_usd: totalCost,
          active_workers: workers.length,
        },
      })
      .select('*')
      .single()

    return NextResponse.json({ report })
  } catch (err) {
    console.error('生成报告失败:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '生成报告失败' },
      { status: 500 }
    )
  }
}
