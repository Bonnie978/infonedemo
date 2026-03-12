import { NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/server'

// GET /api/workers — 获取员工列表
export async function GET() {
  try {
    const supabase = createAdminSupabase()
    const { data: workers } = await supabase
      .from('workers')
      .select('*, worker_type:worker_types(*)')
      .order('created_at', { ascending: false })

    return NextResponse.json({ workers: workers || [] })
  } catch {
    return NextResponse.json({ error: '获取员工失败' }, { status: 500 })
  }
}
