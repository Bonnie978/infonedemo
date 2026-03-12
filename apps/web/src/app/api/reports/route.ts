import { NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'

// GET /api/reports — 获取报告列表
export async function GET() {
  try {
    const supabase = createAdminSupabase()
    const { data: reports } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20)

    return NextResponse.json({ reports: reports || [] })
  } catch {
    return NextResponse.json({ error: '获取报告失败' }, { status: 500 })
  }
}
