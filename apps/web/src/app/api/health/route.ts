import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({ ok: true, role: 'queen', uptime_ms: Math.round(performance.now()) })
}
