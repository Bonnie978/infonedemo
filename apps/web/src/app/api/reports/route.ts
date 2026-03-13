import { NextResponse } from 'next/server'
import { query, parseJsonFields } from '@/lib/db'

// GET /api/reports — 获取报告列表
export async function GET() {
  try {
    const reports = await query(
      'SELECT * FROM reports ORDER BY created_at DESC LIMIT 20'
    )

    return NextResponse.json({ reports: reports.map(parseJsonFields) })
  } catch {
    return NextResponse.json({ error: '获取报告失败' }, { status: 500 })
  }
}
