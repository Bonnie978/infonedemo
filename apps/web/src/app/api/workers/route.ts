import { NextResponse } from 'next/server'
import { queryWorkersWithType } from '@/lib/db'

// GET /api/workers — 获取员工列表
export async function GET() {
  try {
    const workers = await queryWorkersWithType()
    return NextResponse.json({ workers })
  } catch {
    return NextResponse.json({ error: '获取员工失败' }, { status: 500 })
  }
}
