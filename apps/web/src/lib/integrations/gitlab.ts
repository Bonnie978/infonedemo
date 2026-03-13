import { getConfig } from '@/lib/config'
import { createLogger } from '@/lib/logger'
import { allAgentConfigs } from '@/configs/agents'
import { insertRow, queryOne, updateWhere } from '@/lib/db'

const log = createLogger('GitLab')
let _sessionToken: string | null = null

interface GitLabUser {
  id: number
  username: string
  name: string
  email: string
}

interface GitLabGroup {
  id: number
  name: string
  path: string
}

interface GitLabProject {
  id: number
  name: string
  path: string
}

function apiBase(): string {
  return `${getConfig().gitlab.url.replace(/\/$/, '')}/api/v4`
}

export function isGitLabEnabled(): boolean {
  const cfg = getConfig().gitlab
  return !!cfg.url && (!!cfg.admin_token || (!!cfg.root_username && !!cfg.root_password))
}

function normalizeAgentUsername(agentId: string): string {
  return `agent_${agentId.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase()}`
}

function agentEmail(agentId: string): string {
  return `${normalizeAgentUsername(agentId)}@infone.local`
}

function agentPassword(agentId: string): string {
  return `${getConfig().gitlab.user_password_prefix}${agentId}`
}

async function gitlabRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await ensureGitLabAdminToken()
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'PRIVATE-TOKEN': token,
      ...(init?.headers || {}),
    },
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`GitLab API ${res.status} ${path}: ${text}`)
  }
  return (await res.json()) as T
}

async function ensureGitLabAdminToken(): Promise<string> {
  const cfg = getConfig().gitlab
  if (cfg.admin_token) return cfg.admin_token
  if (_sessionToken) return _sessionToken

  const login = cfg.root_username
  const password = cfg.root_password
  if (!login || !password) {
    throw new Error('GitLab admin auth not configured. Set gitlab.admin_token or root credentials in config.json')
  }

  const base = apiBase()

  // Prefer legacy /session login when PAT is not provided.
  // This keeps setup fully config.json-driven without extra .env steps.
  const attempts: Array<() => Promise<Response>> = [
    () =>
      fetch(`${base}/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
      }),
    () =>
      fetch(`${base}/session?login=${encodeURIComponent(login)}&password=${encodeURIComponent(password)}`, {
        method: 'POST',
      }),
  ]

  for (const attempt of attempts) {
    try {
      const res = await attempt()
      if (!res.ok) continue
      const data = (await res.json()) as { private_token?: string }
      if (data.private_token) {
        _sessionToken = data.private_token
        log.info('GitLab admin token obtained via session API')
        return data.private_token
      }
    } catch {
      // Try next auth method.
    }
  }

  throw new Error('Failed to obtain GitLab admin token automatically. Please set gitlab.admin_token in config.json')
}

async function findUserByUsername(username: string): Promise<GitLabUser | null> {
  const users = await gitlabRequest<GitLabUser[]>(`/users?username=${encodeURIComponent(username)}`)
  return users[0] ?? null
}

async function ensureUser(agentId: string): Promise<GitLabUser> {
  const username = normalizeAgentUsername(agentId)
  const existing = await findUserByUsername(username)
  if (existing) return existing
  return await gitlabRequest<GitLabUser>('/users', {
    method: 'POST',
    body: JSON.stringify({
      email: agentEmail(agentId),
      username,
      name: `Agent ${agentId}`,
      password: agentPassword(agentId),
      skip_confirmation: true,
    }),
  })
}

async function findGroup(path: string): Promise<GitLabGroup | null> {
  try {
    return await gitlabRequest<GitLabGroup>(`/groups/${encodeURIComponent(path)}`)
  } catch {
    return null
  }
}

async function ensureGroup(): Promise<GitLabGroup> {
  const cfg = getConfig().gitlab
  const existing = await findGroup(cfg.group_path)
  if (existing) return existing
  return await gitlabRequest<GitLabGroup>('/groups', {
    method: 'POST',
    body: JSON.stringify({
      name: cfg.group_name,
      path: cfg.group_path,
      visibility: 'private',
    }),
  })
}

async function findProject(fullPath: string): Promise<GitLabProject | null> {
  try {
    return await gitlabRequest<GitLabProject>(`/projects/${encodeURIComponent(fullPath)}`)
  } catch {
    return null
  }
}

async function ensureProject(group: GitLabGroup): Promise<GitLabProject> {
  const cfg = getConfig().gitlab
  const fullPath = `${cfg.group_path}/${cfg.project_path}`
  const existing = await findProject(fullPath)
  if (existing) return existing
  return await gitlabRequest<GitLabProject>('/projects', {
    method: 'POST',
    body: JSON.stringify({
      namespace_id: group.id,
      name: cfg.project_name,
      path: cfg.project_path,
      visibility: 'private',
      initialize_with_readme: true,
    }),
  })
}

function toAccessLevel(level: number | 'guest' | 'reporter' | 'developer' | 'maintainer' | 'owner'): number {
  if (typeof level === 'number') return level
  const map: Record<string, number> = { guest: 10, reporter: 20, developer: 30, maintainer: 40, owner: 50 }
  return map[level] ?? 30
}

export async function grantProjectAccessByAgent(
  agentId: string,
  level: number | 'guest' | 'reporter' | 'developer' | 'maintainer' | 'owner'
): Promise<{ agent_id: string; username: string; access_level: number; project_id: number }> {
  if (!isGitLabEnabled()) {
    throw new Error('GitLab is not enabled. Please set gitlab.admin_token in config.json.')
  }

  const group = await ensureGroup()
  const project = await ensureProject(group)
  const user = await ensureUser(agentId)
  const accessLevel = toAccessLevel(level)

  try {
    await gitlabRequest(`/projects/${project.id}/members/${user.id}`, {
      method: 'PUT',
      body: JSON.stringify({ access_level: accessLevel }),
    })
  } catch {
    await gitlabRequest(`/projects/${project.id}/members`, {
      method: 'POST',
      body: JSON.stringify({ user_id: user.id, access_level: accessLevel }),
    })
  }

  const existing = await queryOne<{ id: string }>('SELECT id FROM gitlab_accounts WHERE agent_id = ?', [agentId])
  if (existing?.id) {
    await updateWhere(
      'gitlab_accounts',
      {
        username: user.username,
        email: user.email,
        gitlab_user_id: user.id,
        access_level: accessLevel,
        project_id: project.id,
        is_active: true,
      },
      'agent_id = ?',
      [agentId]
    )
  } else {
    await insertRow('gitlab_accounts', {
      agent_id: agentId,
      username: user.username,
      email: user.email,
      gitlab_user_id: user.id,
      access_level: accessLevel,
      project_id: project.id,
      is_active: true,
    })
  }

  return { agent_id: agentId, username: user.username, access_level: accessLevel, project_id: project.id }
}

export async function provisionGitLabForAllAgents(): Promise<{ total: number; provisioned: number; skipped: boolean }> {
  const cfg = getConfig().gitlab
  if (!cfg.auto_provision || !isGitLabEnabled()) {
    return { total: allAgentConfigs.length, provisioned: 0, skipped: true }
  }

  let provisioned = 0
  for (const agent of allAgentConfigs) {
    try {
      const level = agent.role === 'queen' ? 50 : cfg.default_access_level
      await grantProjectAccessByAgent(agent.agent_id, level)
      provisioned++
    } catch (error) {
      log.warn(`Provision failed for ${agent.agent_id}`, {
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { total: allAgentConfigs.length, provisioned, skipped: false }
}
