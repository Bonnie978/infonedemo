export interface SharedToolDefinition {
  id: string
  name: string
  description: string
  runtime: 'native' | 'mcp' | 'external'
}

export const SHARED_TOOLS: Record<string, SharedToolDefinition> = {
  // Workspace / code tools
  read_file: {
    id: 'read_file',
    name: 'Read File',
    description: 'Read file contents from workspace',
    runtime: 'native',
  },
  write_file: {
    id: 'write_file',
    name: 'Write File',
    description: 'Create or overwrite files in workspace',
    runtime: 'native',
  },
  web_search: {
    id: 'web_search',
    name: 'Web Search',
    description: 'Search public web resources for research',
    runtime: 'external',
  },
  fetch_url: {
    id: 'fetch_url',
    name: 'Fetch URL',
    description: 'Fetch and parse URL content',
    runtime: 'external',
  },
  edit_file: {
    id: 'edit_file',
    name: 'Edit File',
    description: 'Patch file with targeted edits',
    runtime: 'native',
  },
  search_codebase: {
    id: 'search_codebase',
    name: 'Search Codebase',
    description: 'Search project files and symbols',
    runtime: 'native',
  },
  run_bash: {
    id: 'run_bash',
    name: 'Run Bash',
    description: 'Execute shell commands in workspace',
    runtime: 'native',
  },
  // Colony / orchestration tools
  send_aip: {
    id: 'send_aip',
    name: 'Send AIP',
    description: 'Send AIP message to another agent',
    runtime: 'native',
  },
  spawn_subordinate: {
    id: 'spawn_subordinate',
    name: 'Spawn Subordinate',
    description: 'Spawn subordinate worker or agent process',
    runtime: 'native',
  },
  get_colony_status: {
    id: 'get_colony_status',
    name: 'Get Colony Status',
    description: 'Query colony-wide status and topology',
    runtime: 'native',
  },
  create_agent: {
    id: 'create_agent',
    name: 'Create Agent',
    description: 'Create a new agent definition and register it',
    runtime: 'native',
  },
  create_container: {
    id: 'create_container',
    name: 'Create Container',
    description: 'Create and start agent container runtime',
    runtime: 'native',
  },
  append_todo: {
    id: 'append_todo',
    name: 'Append Todo',
    description: 'Append execution todo items',
    runtime: 'native',
  },
  append_report: {
    id: 'append_report',
    name: 'Append Report',
    description: 'Append findings to structured report output',
    runtime: 'native',
  },
  // GitLab tools
  gitlab_list_projects: {
    id: 'gitlab_list_projects',
    name: 'GitLab List Projects',
    description: 'List accessible projects in GitLab',
    runtime: 'external',
  },
  gitlab_get_file: {
    id: 'gitlab_get_file',
    name: 'GitLab Get File',
    description: 'Read repository files from shared GitLab',
    runtime: 'external',
  },
  gitlab_create_branch: {
    id: 'gitlab_create_branch',
    name: 'GitLab Create Branch',
    description: 'Create branch in shared GitLab repository',
    runtime: 'external',
  },
  gitlab_create_merge_request: {
    id: 'gitlab_create_merge_request',
    name: 'GitLab Create Merge Request',
    description: 'Create merge request to submit code changes',
    runtime: 'external',
  },
  gitlab_trigger_pipeline: {
    id: 'gitlab_trigger_pipeline',
    name: 'GitLab Trigger Pipeline',
    description: 'Trigger CI pipeline for selected ref',
    runtime: 'external',
  },
  gitlab_pipeline_status: {
    id: 'gitlab_pipeline_status',
    name: 'GitLab Pipeline Status',
    description: 'Query pipeline execution status',
    runtime: 'external',
  },
  gitlab_grant_access: {
    id: 'gitlab_grant_access',
    name: 'GitLab Grant Access',
    description: 'Grant or update project role for an agent account',
    runtime: 'external',
  },
}

export function resolveAllowedTools(toolIds: string[]): string[] {
  if (toolIds.includes('all_tools') || toolIds.includes('*')) {
    return Object.keys(SHARED_TOOLS)
  }
  const unique = Array.from(new Set(toolIds))
  for (const id of unique) {
    if (!SHARED_TOOLS[id]) {
      throw new Error(`Unknown tool id: ${id}`)
    }
  }
  return unique
}

export function listSharedToolIds(): string[] {
  return Object.keys(SHARED_TOOLS)
}
