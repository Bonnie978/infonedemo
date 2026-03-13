// =============================================================
// MySQL Database Layer
//
// Auto-creates database and tables on first connection.
// Provides query helpers for the rest of the application.
// =============================================================

import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'

type Params = (string | number | boolean | null | Buffer)[]
import { getConfig } from './config'
import { createLogger } from './logger'
import { SCHEMA_SQL } from './schema'

const log = createLogger('DB')

let _pool: Pool | null = null
let _initialized = false

export function getPool(): Pool {
  if (!_pool) {
    const cfg = getConfig().mysql
    _pool = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      waitForConnections: true,
      connectionLimit: 20,
      charset: 'utf8mb4',
      timezone: '+00:00',
    })
    log.info('Pool created', { host: cfg.host, port: cfg.port, database: cfg.database })
  }
  return _pool
}

async function ensureDatabase(): Promise<void> {
  const cfg = getConfig().mysql
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
  })
  await conn.execute(
    `CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  )
  await conn.end()
  log.info(`Database "${cfg.database}" ensured`)
}

export async function ensureSchema(): Promise<void> {
  if (_initialized) return
  _initialized = true

  await ensureDatabase()
  const pool = getPool()

  for (const stmt of SCHEMA_SQL) {
    await pool.execute(stmt)
  }
  log.info('Schema initialized — all tables ready')
}

// ─────── Query Helpers ───────

export async function query<T = RowDataPacket>(sql: string, params?: unknown[]): Promise<T[]> {
  if (!_initialized) await ensureSchema()
  const [rows] = await getPool().execute(sql, (params ?? []) as Params) as [RowDataPacket[], unknown]
  return rows as T[]
}

export async function queryOne<T = RowDataPacket>(sql: string, params?: unknown[]): Promise<T | null> {
  const rows = await query<T>(sql, params)
  return rows[0] ?? null
}

export async function execute(sql: string, params?: unknown[]): Promise<ResultSetHeader> {
  if (!_initialized) await ensureSchema()
  const [result] = await getPool().execute(sql, (params ?? []) as Params) as [ResultSetHeader, unknown]
  return result
}

export async function insertRow(
  table: string,
  data: Record<string, unknown>
): Promise<string> {
  const id = (data.id as string) || crypto.randomUUID()
  const row: Record<string, unknown> = { id, ...data }
  const keys = Object.keys(row)
  const placeholders = keys.map(() => '?').join(', ')
  const values = keys.map((k) => {
    const v = row[k]
    if (v === null || v === undefined) return null
    if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v)
    return v
  })
  await execute(
    `INSERT INTO \`${table}\` (${keys.map((k) => `\`${k}\``).join(', ')}) VALUES (${placeholders})`,
    values
  )
  return id
}

export async function insertRows(
  table: string,
  rows: Record<string, unknown>[]
): Promise<void> {
  if (rows.length === 0) return
  for (const row of rows) {
    await insertRow(table, row)
  }
}

export async function updateRow(
  table: string,
  id: string,
  data: Record<string, unknown>
): Promise<void> {
  const keys = Object.keys(data)
  if (keys.length === 0) return
  const sets = keys.map((k) => `\`${k}\` = ?`).join(', ')
  const values = keys.map((k) => {
    const v = data[k]
    if (v === null || v === undefined) return null
    if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v)
    return v
  })
  await execute(`UPDATE \`${table}\` SET ${sets} WHERE id = ?`, [...values, id])
}

export async function updateWhere(
  table: string,
  data: Record<string, unknown>,
  where: string,
  whereParams: unknown[]
): Promise<void> {
  const keys = Object.keys(data)
  if (keys.length === 0) return
  const sets = keys.map((k) => `\`${k}\` = ?`).join(', ')
  const values = keys.map((k) => {
    const v = data[k]
    if (v === null || v === undefined) return null
    if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v)
    return v
  })
  await execute(`UPDATE \`${table}\` SET ${sets} WHERE ${where}`, [...values, ...whereParams])
}

// ─────── Join Helper ───────

const WT_JSON = `
  CASE WHEN wt.id IS NOT NULL THEN JSON_OBJECT(
    'id', wt.id, 'name', wt.name, 'description', wt.description,
    'avatar', wt.avatar, 'engine', wt.engine, 'model', wt.model,
    'system_prompt', wt.system_prompt, 'claude_md', wt.claude_md,
    'soul_md', wt.soul_md, 'constraint_md', wt.constraint_md,
    'cost_limit_usd', wt.cost_limit_usd, 'max_turns', wt.max_turns,
    'is_builtin', CAST(wt.is_builtin AS JSON),
    'agent_id', wt.agent_id, 'role', wt.role, 'namespace', wt.namespace,
    'mcp_servers', wt.mcp_servers, 'skills', wt.skills,
    'allowed_tools', wt.allowed_tools, 'presentation', wt.presentation,
    'skills_aip', wt.skills_aip, 'supported_versions', wt.supported_versions,
    'created_at', wt.created_at, 'updated_at', wt.updated_at
  ) ELSE NULL END
`.trim()

export async function queryTasksWithType(where: string, params: unknown[], orderBy = 't.priority ASC'): Promise<RowDataPacket[]> {
  const sql = `
    SELECT t.*, ${WT_JSON} as worker_type
    FROM tasks t
    LEFT JOIN worker_types wt ON t.worker_type_id = wt.id
    WHERE ${where}
    ORDER BY ${orderBy}
  `
  const rows = await query(sql, params)
  return rows.map(parseJsonFields)
}

export async function queryWorkersWithType(where?: string, params?: unknown[]): Promise<RowDataPacket[]> {
  const wtJson = WT_JSON.replace(/\bwt\b/g, 'wt2')
  const sql = `
    SELECT w.*,
      ${wtJson.replace(/wt2/g, 'wt')} as worker_type
    FROM workers w
    LEFT JOIN worker_types wt ON w.worker_type_id = wt.id
    ${where ? `WHERE ${where}` : ''}
    ORDER BY w.created_at DESC
  `
  const rows = await query(sql, params)
  return rows.map(parseJsonFields)
}

// ─────── JSON Field Parser ───────

export function parseJsonFields<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row }
  for (const key of Object.keys(out)) {
    const v = out[key]
    if (typeof v === 'string') {
      if ((v.startsWith('{') && v.endsWith('}')) || (v.startsWith('[') && v.endsWith(']'))) {
        try { (out as Record<string, unknown>)[key] = JSON.parse(v) } catch { /* keep string */ }
      }
    }
  }
  return out
}
