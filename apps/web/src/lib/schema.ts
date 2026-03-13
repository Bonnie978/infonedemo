// =============================================================
// Auto-Schema — CREATE TABLE IF NOT EXISTS for all tables.
// Called once on startup by db.ts ensureSchema().
// =============================================================

export const SCHEMA_SQL: string[] = [
  // ── worker_types ──
  `CREATE TABLE IF NOT EXISTS worker_types (
    id CHAR(36) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    avatar VARCHAR(32),
    engine VARCHAR(64) NOT NULL DEFAULT 'claude',
    model VARCHAR(128) NOT NULL DEFAULT '',
    system_prompt TEXT NOT NULL,
    mcp_servers JSON DEFAULT (JSON_ARRAY()),
    skills JSON DEFAULT (JSON_ARRAY()),
    allowed_tools JSON DEFAULT (JSON_ARRAY()),
    claude_md TEXT,
    soul_md TEXT,
    constraint_md TEXT,
    cost_limit_usd DECIMAL(10,4) DEFAULT 1.0,
    max_turns INT DEFAULT 50,
    is_builtin BOOLEAN DEFAULT FALSE,
    agent_id VARCHAR(128) UNIQUE,
    role VARCHAR(64),
    namespace VARCHAR(64) DEFAULT 'infone',
    presentation JSON DEFAULT (JSON_OBJECT()),
    skills_aip JSON DEFAULT (JSON_ARRAY()),
    supported_versions JSON DEFAULT (JSON_ARRAY()),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── goals ──
  `CREATE TABLE IF NOT EXISTS goals (
    id CHAR(36) PRIMARY KEY,
    original_input TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    task_tree JSON,
    result_summary TEXT,
    total_cost_usd DECIMAL(10,6) DEFAULT 0,
    total_input_tokens INT DEFAULT 0,
    total_output_tokens INT DEFAULT 0,
    trace_id VARCHAR(128),
    authority_weight INT DEFAULT 50,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_goals_trace_id (trace_id),
    INDEX idx_goals_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── tasks ──
  `CREATE TABLE IF NOT EXISTS tasks (
    id CHAR(36) PRIMARY KEY,
    goal_id CHAR(36) NOT NULL,
    parent_task_id CHAR(36),
    title VARCHAR(512) NOT NULL,
    description TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    worker_type_id CHAR(36),
    worker_id CHAR(36),
    priority INT DEFAULT 0,
    dependencies JSON DEFAULT (JSON_ARRAY()),
    cost_usd DECIMAL(10,6) DEFAULT 0,
    input_tokens INT DEFAULT 0,
    output_tokens INT DEFAULT 0,
    result LONGTEXT,
    error_message TEXT,
    started_at DATETIME,
    completed_at DATETIME,
    trace_id VARCHAR(128),
    agent_id VARCHAR(128),
    aip_message_id VARCHAR(128),
    requires_approval BOOLEAN DEFAULT FALSE,
    approval_state VARCHAR(32) DEFAULT 'not_required',
    approved_by VARCHAR(128),
    authority_weight INT DEFAULT 50,
    estimated_budget_usd DECIMAL(10,4),
    constraints_json JSON DEFAULT (JSON_ARRAY()),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_tasks_goal_id (goal_id),
    INDEX idx_tasks_status (status),
    INDEX idx_tasks_worker_id (worker_id),
    INDEX idx_tasks_trace_id (trace_id),
    INDEX idx_tasks_agent_id (agent_id),
    INDEX idx_tasks_approval_state (approval_state),
    FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
    FOREIGN KEY (worker_type_id) REFERENCES worker_types(id),
    FOREIGN KEY (parent_task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── workers ──
  `CREATE TABLE IF NOT EXISTS workers (
    id CHAR(36) PRIMARY KEY,
    worker_type_id CHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'idle',
    current_task_id CHAR(36),
    total_cost_usd DECIMAL(10,6) DEFAULT 0,
    total_tasks_completed INT DEFAULT 0,
    total_input_tokens INT DEFAULT 0,
    total_output_tokens INT DEFAULT 0,
    workspace_path TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_workers_status (status),
    FOREIGN KEY (worker_type_id) REFERENCES worker_types(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── task_logs ──
  `CREATE TABLE IF NOT EXISTS task_logs (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36) NOT NULL,
    worker_id CHAR(36),
    log_type VARCHAR(32) NOT NULL DEFAULT 'text',
    content TEXT NOT NULL,
    metadata JSON,
    trace_id VARCHAR(128),
    agent_id VARCHAR(128),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_task_logs_task_id (task_id),
    INDEX idx_task_logs_created_at (created_at),
    INDEX idx_task_logs_trace_id (trace_id),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── cost_records ──
  `CREATE TABLE IF NOT EXISTS cost_records (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36),
    worker_id CHAR(36),
    goal_id CHAR(36),
    model VARCHAR(128) NOT NULL,
    input_tokens INT NOT NULL DEFAULT 0,
    output_tokens INT NOT NULL DEFAULT 0,
    cost_usd DECIMAL(10,6) NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_cost_records_goal_id (goal_id),
    INDEX idx_cost_records_task_id (task_id),
    INDEX idx_cost_records_created_at (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── cost_alerts ──
  `CREATE TABLE IF NOT EXISTS cost_alerts (
    id CHAR(36) PRIMARY KEY,
    scope VARCHAR(32) NOT NULL,
    scope_id CHAR(36),
    threshold_usd DECIMAL(10,4) NOT NULL,
    action VARCHAR(32) NOT NULL DEFAULT 'warn',
    is_triggered BOOLEAN DEFAULT FALSE,
    triggered_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── reports ──
  `CREATE TABLE IF NOT EXISTS reports (
    id CHAR(36) PRIMARY KEY,
    report_type VARCHAR(32) NOT NULL DEFAULT 'daily',
    title VARCHAR(512) NOT NULL,
    period_start DATETIME NOT NULL,
    period_end DATETIME NOT NULL,
    content_md LONGTEXT,
    metrics JSON,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── artifacts ──
  `CREATE TABLE IF NOT EXISTS artifacts (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36) NOT NULL,
    artifact_type VARCHAR(32) NOT NULL DEFAULT 'text',
    name VARCHAR(512) NOT NULL,
    content LONGTEXT,
    file_path TEXT,
    metadata JSON,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_artifacts_task_id (task_id),
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── aip_messages ──
  `CREATE TABLE IF NOT EXISTS aip_messages (
    id CHAR(36) PRIMARY KEY,
    message_id VARCHAR(128) NOT NULL UNIQUE,
    version VARCHAR(16) NOT NULL DEFAULT '1.0',
    from_agent VARCHAR(128) NOT NULL,
    to_agent VARCHAR(128) NOT NULL,
    action VARCHAR(64) NOT NULL,
    intent TEXT,
    task_id VARCHAR(128),
    trace_id VARCHAR(128),
    correlation_id VARCHAR(128),
    parent_message_id VARCHAR(128),
    payload JSON,
    governance JSON,
    ack_status VARCHAR(32),
    ack_error TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_aip_messages_trace_id (trace_id),
    INDEX idx_aip_messages_task_id (task_id),
    INDEX idx_aip_messages_from (from_agent),
    INDEX idx_aip_messages_to (to_agent),
    INDEX idx_aip_messages_action (action)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── trace_events ──
  `CREATE TABLE IF NOT EXISTS trace_events (
    id CHAR(36) PRIMARY KEY,
    trace_id VARCHAR(128) NOT NULL,
    span_id VARCHAR(128) NOT NULL,
    parent_span_id VARCHAR(128),
    agent_id VARCHAR(128) NOT NULL,
    event VARCHAR(64) NOT NULL,
    data JSON DEFAULT (JSON_OBJECT()),
    ts DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_trace_events_trace_id (trace_id),
    INDEX idx_trace_events_agent_id (agent_id),
    INDEX idx_trace_events_ts (ts)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── approval_records ──
  `CREATE TABLE IF NOT EXISTS approval_records (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36),
    goal_id CHAR(36),
    requested_by VARCHAR(128) NOT NULL,
    approved_by VARCHAR(128),
    state VARCHAR(32) NOT NULL DEFAULT 'pending',
    reason TEXT,
    constraints_snapshot JSON,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME,
    INDEX idx_approval_records_task_id (task_id),
    INDEX idx_approval_records_state (state)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ── gitlab_accounts ──
  `CREATE TABLE IF NOT EXISTS gitlab_accounts (
    id CHAR(36) PRIMARY KEY,
    agent_id VARCHAR(128) NOT NULL UNIQUE,
    username VARCHAR(255) NOT NULL UNIQUE,
    email VARCHAR(320) NOT NULL UNIQUE,
    gitlab_user_id INT NOT NULL,
    access_level INT NOT NULL DEFAULT 30,
    project_id INT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_gitlab_accounts_agent_id (agent_id),
    INDEX idx_gitlab_accounts_gitlab_user_id (gitlab_user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
]
