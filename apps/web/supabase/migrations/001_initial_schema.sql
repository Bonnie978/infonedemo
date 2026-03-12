-- ============================================
-- 数字员工工作系统 - 初始数据库 Schema
-- ============================================

-- 启用必要扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. worker_types - 员工类型模板
-- ============================================
CREATE TABLE worker_types (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  avatar TEXT,  -- emoji 或图标标识
  engine TEXT NOT NULL DEFAULT 'claude',
  model TEXT NOT NULL DEFAULT 'claude-sonnet-4-20250514',
  system_prompt TEXT NOT NULL,
  mcp_servers JSONB DEFAULT '[]'::jsonb,
  skills TEXT[] DEFAULT '{}',
  allowed_tools TEXT[] DEFAULT '{}',
  claude_md TEXT,
  cost_limit_usd NUMERIC(10, 4) DEFAULT 1.0,
  max_turns INTEGER DEFAULT 50,
  is_builtin BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 2. goals - 用户目标
-- ============================================
CREATE TABLE goals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  original_input TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'decomposing', 'ready', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  task_tree JSONB,  -- 任务分解结果的 JSON 快照
  result_summary TEXT,
  total_cost_usd NUMERIC(10, 6) DEFAULT 0,
  total_input_tokens INTEGER DEFAULT 0,
  total_output_tokens INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 3. tasks - 任务 (支持两层)
-- ============================================
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  parent_task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'queued', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  worker_type_id UUID REFERENCES worker_types(id),
  worker_id UUID,  -- 分配的具体员工实例
  priority INTEGER DEFAULT 0,
  dependencies UUID[] DEFAULT '{}',  -- 依赖的任务 ID 列表
  cost_usd NUMERIC(10, 6) DEFAULT 0,
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  result TEXT,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 4. workers - 员工实例
-- ============================================
CREATE TABLE workers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  worker_type_id UUID NOT NULL REFERENCES worker_types(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'idle'
    CHECK (status IN ('idle', 'busy', 'paused', 'error', 'offline')),
  current_task_id UUID REFERENCES tasks(id),
  total_cost_usd NUMERIC(10, 6) DEFAULT 0,
  total_tasks_completed INTEGER DEFAULT 0,
  total_input_tokens INTEGER DEFAULT 0,
  total_output_tokens INTEGER DEFAULT 0,
  workspace_path TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 回填 tasks.worker_id 外键
ALTER TABLE tasks ADD CONSTRAINT fk_tasks_worker
  FOREIGN KEY (worker_id) REFERENCES workers(id);

-- ============================================
-- 5. task_logs - 实时日志
-- ============================================
CREATE TABLE task_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES workers(id),
  log_type TEXT NOT NULL DEFAULT 'text'
    CHECK (log_type IN ('text', 'tool_start', 'tool_end', 'thinking', 'artifact', 'error', 'system')),
  content TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 6. cost_records - 成本明细
-- ============================================
CREATE TABLE cost_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES workers(id),
  goal_id UUID REFERENCES goals(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 7. cost_alerts - 成本预警
-- ============================================
CREATE TABLE cost_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  scope TEXT NOT NULL
    CHECK (scope IN ('task', 'worker', 'goal', 'global')),
  scope_id UUID,  -- 关联的具体 ID (null 则为 global)
  threshold_usd NUMERIC(10, 4) NOT NULL,
  action TEXT NOT NULL DEFAULT 'warn'
    CHECK (action IN ('warn', 'pause', 'terminate')),
  is_triggered BOOLEAN DEFAULT false,
  triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 8. reports - 经营报告
-- ============================================
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_type TEXT NOT NULL DEFAULT 'daily'
    CHECK (report_type IN ('daily', 'weekly', 'monthly', 'custom')),
  title TEXT NOT NULL,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  content_md TEXT,
  metrics JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 9. artifacts - 中间产物
-- ============================================
CREATE TABLE artifacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  artifact_type TEXT NOT NULL DEFAULT 'text'
    CHECK (artifact_type IN ('text', 'code', 'file', 'image', 'data')),
  name TEXT NOT NULL,
  content TEXT,
  file_path TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- 索引
-- ============================================
CREATE INDEX idx_tasks_goal_id ON tasks(goal_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_worker_id ON tasks(worker_id);
CREATE INDEX idx_task_logs_task_id ON task_logs(task_id);
CREATE INDEX idx_task_logs_created_at ON task_logs(created_at);
CREATE INDEX idx_cost_records_goal_id ON cost_records(goal_id);
CREATE INDEX idx_cost_records_task_id ON cost_records(task_id);
CREATE INDEX idx_cost_records_created_at ON cost_records(created_at);
CREATE INDEX idx_workers_status ON workers(status);
CREATE INDEX idx_artifacts_task_id ON artifacts(task_id);

-- ============================================
-- updated_at 自动更新触发器
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_worker_types_updated_at
  BEFORE UPDATE ON worker_types
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_goals_updated_at
  BEFORE UPDATE ON goals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_tasks_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_workers_updated_at
  BEFORE UPDATE ON workers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================
-- Realtime 启用
-- ============================================
ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE workers;
ALTER PUBLICATION supabase_realtime ADD TABLE goals;
ALTER PUBLICATION supabase_realtime ADD TABLE task_logs;
