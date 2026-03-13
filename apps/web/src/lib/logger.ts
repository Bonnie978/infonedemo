// =============================================================
// Structured Logger — human-readable terminal output + optional file persistence
//
// Usage:
//   import { createLogger } from '@/lib/logger'
//   const log = createLogger('Queen')
//   log.info('Goal created', { goalId: '123' })
//   log.error('Decompose failed', { err })
//
// Levels: debug < info < warn < error
// Controlled by config.ants.trace_log (debug on/off) or LOG_LEVEL env var.
// File logging: writes to logs/ directory when LOG_FILE=1 or in production.
// =============================================================

declare const __non_webpack_require__: ((id: string) => unknown) | undefined

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const LEVEL_RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }

const COLORS: Record<LogLevel, string> = {
  debug: '\x1b[90m',   // gray
  info:  '\x1b[36m',   // cyan
  warn:  '\x1b[33m',   // yellow
  error: '\x1b[31m',   // red
}
const RESET = '\x1b[0m'
const BOLD  = '\x1b[1m'
const DIM   = '\x1b[2m'

const _proc = (typeof globalThis !== 'undefined' ? (globalThis as Record<string, unknown>).process : undefined) as
  | { env: Record<string, string | undefined>; cwd: () => string; stdout?: { write: (s: string) => void } }
  | undefined

function getMinLevel(): LogLevel {
  const env = _proc?.env.LOG_LEVEL?.toLowerCase()
  if (env && env in LEVEL_RANK) return env as LogLevel
  return _proc?.env.NODE_ENV === 'production' ? 'info' : 'debug'
}

function shouldLogToFile(): boolean {
  return _proc?.env.LOG_FILE === '1' || _proc?.env.NODE_ENV === 'production'
}

// ─────── File Writer (lazy init) ───────

let _fileStream: { write: (s: string) => void; end: () => void } | null | false = null

function getFileStream(): { write: (s: string) => void } | null {
  if (_fileStream === false) return null
  if (_fileStream) return _fileStream

  if (!shouldLogToFile()) {
    _fileStream = false
    return null
  }

  try {
    const _require_fn: ((id: string) => unknown) | undefined =
      typeof __non_webpack_require__ !== 'undefined' ? __non_webpack_require__ : undefined
    if (!_require_fn || !_proc) { _fileStream = false; return null }

    const fs = _require_fn('fs') as {
      mkdirSync: (p: string, o?: { recursive?: boolean }) => void
      createWriteStream: (p: string, o?: { flags?: string }) => { write: (s: string) => void; end: () => void }
    }
    const path = _require_fn('path') as { resolve: (...args: string[]) => string }

    const logDir = path.resolve(_proc.cwd(), 'logs')
    fs.mkdirSync(logDir, { recursive: true })

    const date = new Date().toISOString().slice(0, 10)
    const logFile = path.resolve(logDir, `infone-${date}.log`)
    _fileStream = fs.createWriteStream(logFile, { flags: 'a' })
    return _fileStream
  } catch {
    _fileStream = false
    return null
  }
}

// ─────── Formatting ───────

function timestamp(): string {
  return new Date().toISOString().slice(11, 23) // HH:mm:ss.SSS
}

function formatMeta(meta?: Record<string, unknown>): string {
  if (!meta || Object.keys(meta).length === 0) return ''
  try {
    return ' ' + JSON.stringify(meta, null, 0)
  } catch {
    return ' [meta serialization error]'
  }
}

// ─────── Logger Factory ───────

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void
  info(msg: string, meta?: Record<string, unknown>): void
  warn(msg: string, meta?: Record<string, unknown>): void
  error(msg: string, meta?: Record<string, unknown>): void
  child(subModule: string): Logger
}

export function createLogger(module: string): Logger {
  const minLevel = getMinLevel()

  function emit(level: LogLevel, msg: string, meta?: Record<string, unknown>) {
    if (LEVEL_RANK[level] < LEVEL_RANK[minLevel]) return

    const ts = timestamp()
    const tag = module.padEnd(16)
    const levelTag = level.toUpperCase().padEnd(5)

    // Terminal (colored)
    const color = COLORS[level]
    const line = `${DIM}${ts}${RESET} ${color}${levelTag}${RESET} ${BOLD}[${tag.trim()}]${RESET} ${msg}${DIM}${formatMeta(meta)}${RESET}`

    if (level === 'error') {
      console.error(line)
    } else if (level === 'warn') {
      console.warn(line)
    } else {
      console.log(line)
    }

    // File (plain text)
    const fileStream = getFileStream()
    if (fileStream) {
      const plain = `${new Date().toISOString()} ${levelTag} [${tag.trim()}] ${msg}${formatMeta(meta)}\n`
      fileStream.write(plain)
    }
  }

  return {
    debug: (msg, meta) => emit('debug', msg, meta),
    info:  (msg, meta) => emit('info',  msg, meta),
    warn:  (msg, meta) => emit('warn',  msg, meta),
    error: (msg, meta) => emit('error', msg, meta),
    child: (sub) => createLogger(`${module}:${sub}`),
  }
}

// Singleton for quick access
const rootLogger = createLogger('Infone')
export default rootLogger
