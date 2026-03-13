// =============================================================
// Unified Configuration — single source of truth.
//
// Priority (highest → lowest):
//   1. process.env overrides  (for Docker / CI)
//   2. config.json            (the file you edit)
//   3. hardcoded defaults     (below)
//
// Server-only: reads the JSON file once at startup via Node APIs.
// =============================================================

/* eslint-disable @typescript-eslint/no-require-imports */

// ─────── Shape ───────

export interface InfoneConfig {
  mysql: {
    host: string
    port: number
    user: string
    password: string
    database: string
  }
  llm: {
    deepseek: { base_url: string; api_key: string; model: string }
    anthropic: { base_url: string; api_key: string; model: string }
  }
  gitlab: {
    url: string
    admin_token: string
    root_username: string
    root_password: string
    group_path: string
    group_name: string
    project_path: string
    project_name: string
    default_access_level: number
    auto_provision: boolean
    user_password_prefix: string
  }
  ants: {
    max_concurrent_agents: number
    workspace_base: string
    trace_log: boolean
    docker_mode: boolean
    worker_urls: Record<string, string>
    auto_spawn: boolean
    image: string
    colony_network: string
    queen_url: string
  }
  queen: { port: number }
  worker: { port: number; agent_id: string }
}

// ─────── Defaults ───────

const DEFAULTS: InfoneConfig = {
  mysql: { host: '127.0.0.1', port: 21001, user: 'infone', password: 'infone', database: 'infone' },
  llm: {
    deepseek: { base_url: 'https://api.deepseek.com', api_key: '', model: 'deepseek-chat' },
    anthropic: { base_url: 'https://api.anthropic.com', api_key: '', model: 'claude-sonnet-4-20250514' },
  },
  gitlab: {
    url: 'http://gitlab',
    admin_token: '',
    root_username: 'root',
    root_password: 'InfoneRoot#2026',
    group_path: 'infone',
    group_name: 'Infone',
    project_path: 'workspace',
    project_name: 'Shared Workspace',
    default_access_level: 30,
    auto_provision: true,
    user_password_prefix: 'InfoneAgent#',
  },
  ants: {
    max_concurrent_agents: 5,
    workspace_base: '/tmp/agent-workspaces',
    trace_log: false,
    docker_mode: false,
    worker_urls: {},
    auto_spawn: false,
    image: 'infone:latest',
    colony_network: 'infone_colony',
    queen_url: 'http://queen:21000',
  },
  queen: { port: 21000 },
  worker: { port: 8000, agent_id: '' },
}

// ─────── Node API access ───────

const _proc = (typeof globalThis !== 'undefined' ? (globalThis as Record<string, unknown>).process : undefined) as
  | { env: Record<string, string | undefined>; cwd: () => string }
  | undefined

declare const __non_webpack_require__: ((id: string) => unknown) | undefined
const _require: ((id: string) => unknown) | undefined =
  typeof __non_webpack_require__ !== 'undefined'
    ? __non_webpack_require__
    : undefined

function nodeRequire<T>(mod: string): T | undefined {
  try { return _require?.(mod) as T | undefined } catch { return undefined }
}

// ─────── Loader ───────

let _cached: InfoneConfig | null = null
let _loadedFrom = '(defaults only)'

function loadJsonFile(): Partial<InfoneConfig> {
  const fs = nodeRequire<{ readFileSync: (p: string, enc: string) => string }>('fs')
  const path = nodeRequire<{ resolve: (...args: string[]) => string }>('path')
  if (!fs || !path || !_proc) return {}

  const cwd = _proc.cwd()
  const searchPaths = [
    path.resolve(cwd, 'config.json'),
    path.resolve(cwd, '../../config.json'),
  ]

  for (const p of searchPaths) {
    try {
      const raw = fs.readFileSync(p, 'utf-8')
      _loadedFrom = p
      return JSON.parse(raw)
    } catch {
      continue
    }
  }
  return {}
}

function envStr(key: string): string | undefined {
  return _proc?.env[key]
}

function envBool(key: string): boolean | undefined {
  const v = envStr(key)
  if (v === undefined) return undefined
  return v === '1' || v === 'true'
}

function envInt(key: string): number | undefined {
  const v = envStr(key)
  if (v === undefined) return undefined
  const n = parseInt(v, 10)
  return isNaN(n) ? undefined : n
}

function parseWorkerUrls(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const pair of raw.split(',')) {
    const trimmed = pair.trim()
    if (!trimmed) continue
    const eq = trimmed.indexOf('=')
    if (eq > 0) {
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
    }
  }
  return out
}

function buildConfig(): InfoneConfig {
  const json = loadJsonFile()

  return {
    mysql: {
      host:     envStr('MYSQL_HOST')     ?? json.mysql?.host     ?? DEFAULTS.mysql.host,
      port:     envInt('MYSQL_PORT')     ?? json.mysql?.port     ?? DEFAULTS.mysql.port,
      user:     envStr('MYSQL_USER')     ?? json.mysql?.user     ?? DEFAULTS.mysql.user,
      password: envStr('MYSQL_PASSWORD') ?? json.mysql?.password ?? DEFAULTS.mysql.password,
      database: envStr('MYSQL_DATABASE') ?? json.mysql?.database ?? DEFAULTS.mysql.database,
    },
    llm: {
      deepseek: {
        base_url: envStr('DEEPSEEK_BASE_URL') ?? json.llm?.deepseek?.base_url ?? DEFAULTS.llm.deepseek.base_url,
        api_key:  envStr('DEEPSEEK_API_KEY')  ?? json.llm?.deepseek?.api_key  ?? DEFAULTS.llm.deepseek.api_key,
        model:    envStr('DEEPSEEK_MODEL')    ?? json.llm?.deepseek?.model    ?? DEFAULTS.llm.deepseek.model,
      },
      anthropic: {
        base_url: envStr('ANTHROPIC_BASE_URL') ?? json.llm?.anthropic?.base_url ?? DEFAULTS.llm.anthropic.base_url,
        api_key:  envStr('ANTHROPIC_API_KEY')  ?? json.llm?.anthropic?.api_key  ?? DEFAULTS.llm.anthropic.api_key,
        model:    envStr('ANTHROPIC_MODEL')    ?? json.llm?.anthropic?.model    ?? DEFAULTS.llm.anthropic.model,
      },
    },
    gitlab: {
      url: envStr('GITLAB_URL') ?? json.gitlab?.url ?? DEFAULTS.gitlab.url,
      admin_token: envStr('GITLAB_ADMIN_TOKEN') ?? json.gitlab?.admin_token ?? DEFAULTS.gitlab.admin_token,
      root_username: envStr('GITLAB_ROOT_USERNAME') ?? json.gitlab?.root_username ?? DEFAULTS.gitlab.root_username,
      root_password: envStr('GITLAB_ROOT_PASSWORD') ?? json.gitlab?.root_password ?? DEFAULTS.gitlab.root_password,
      group_path: envStr('GITLAB_GROUP_PATH') ?? json.gitlab?.group_path ?? DEFAULTS.gitlab.group_path,
      group_name: envStr('GITLAB_GROUP_NAME') ?? json.gitlab?.group_name ?? DEFAULTS.gitlab.group_name,
      project_path: envStr('GITLAB_PROJECT_PATH') ?? json.gitlab?.project_path ?? DEFAULTS.gitlab.project_path,
      project_name: envStr('GITLAB_PROJECT_NAME') ?? json.gitlab?.project_name ?? DEFAULTS.gitlab.project_name,
      default_access_level: envInt('GITLAB_DEFAULT_ACCESS_LEVEL') ?? json.gitlab?.default_access_level ?? DEFAULTS.gitlab.default_access_level,
      auto_provision: envBool('GITLAB_AUTO_PROVISION') ?? json.gitlab?.auto_provision ?? DEFAULTS.gitlab.auto_provision,
      user_password_prefix: envStr('GITLAB_USER_PASSWORD_PREFIX') ?? json.gitlab?.user_password_prefix ?? DEFAULTS.gitlab.user_password_prefix,
    },
    ants: {
      max_concurrent_agents: envInt('MAX_CONCURRENT_AGENTS')   ?? json.ants?.max_concurrent_agents ?? DEFAULTS.ants.max_concurrent_agents,
      workspace_base:        envStr('AGENT_WORKSPACE_BASE')    ?? json.ants?.workspace_base        ?? DEFAULTS.ants.workspace_base,
      trace_log:             envBool('AIP_TRACE_LOG')          ?? json.ants?.trace_log             ?? DEFAULTS.ants.trace_log,
      docker_mode:           envBool('DOCKER_MODE')            ?? json.ants?.docker_mode           ?? DEFAULTS.ants.docker_mode,
      worker_urls:           envStr('WORKER_URLS') ? parseWorkerUrls(envStr('WORKER_URLS')!) : (json.ants?.worker_urls ?? DEFAULTS.ants.worker_urls),
      auto_spawn:            envBool('ANTS_AUTO_SPAWN')        ?? json.ants?.auto_spawn            ?? DEFAULTS.ants.auto_spawn,
      image:                 envStr('ANTS_IMAGE')              ?? json.ants?.image                 ?? DEFAULTS.ants.image,
      colony_network:        envStr('COLONY_NETWORK')          ?? json.ants?.colony_network        ?? DEFAULTS.ants.colony_network,
      queen_url:             envStr('QUEEN_URL')               ?? json.ants?.queen_url             ?? DEFAULTS.ants.queen_url,
    },
    queen: {
      port: envInt('PORT') ?? json.queen?.port ?? DEFAULTS.queen.port,
    },
    worker: {
      port:     envInt('PORT')      ?? json.worker?.port     ?? DEFAULTS.worker.port,
      agent_id: envStr('AGENT_ID')  ?? json.worker?.agent_id ?? DEFAULTS.worker.agent_id,
    },
  }
}

// ─────── Public API ───────

export function getConfig(): InfoneConfig {
  if (!_cached) {
    _cached = buildConfig()
    const hasMysql    = !!_cached.mysql.host
    const hasDeepSeek = !!_cached.llm.deepseek.api_key
    const hasClaude   = !!_cached.llm.anthropic.api_key
    const hasGitLab   = !!_cached.gitlab.admin_token || (!!_cached.gitlab.root_username && !!_cached.gitlab.root_password)
    console.log(
      `\x1b[36m[Config]\x1b[0m Loaded from \x1b[1m${_loadedFrom}\x1b[0m` +
      ` | mysql:${hasMysql ? '✓' : '✗'} deepseek:${hasDeepSeek ? '✓' : '✗'} claude:${hasClaude ? '✓' : '✗'} gitlab:${hasGitLab ? '✓' : '✗'}` +
      ` | mode:${_cached.ants.docker_mode ? 'docker' : 'local'}`
    )
  }
  return _cached
}

export function reloadConfig(): InfoneConfig {
  _cached = null
  return getConfig()
}
