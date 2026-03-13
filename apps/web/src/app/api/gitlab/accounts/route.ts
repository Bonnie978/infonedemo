import { NextResponse } from 'next/server'
import { query } from '@/lib/db'

export async function GET() {
  const rows = await query(
    `SELECT agent_id, username, email, gitlab_user_id, access_level, project_id, is_active, created_at, updated_at
     FROM gitlab_accounts
     ORDER BY agent_id ASC`,
    []
  )
  return NextResponse.json({ ok: true, accounts: rows })
}
