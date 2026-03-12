# Infone - AI 数字员工团队管理平台

自然语言驱动的 AI 数字员工系统。用户输入目标，系统自动分解任务、匹配员工、并行执行、实时追踪成本，全程可视化。

## 技术栈

| 层 | 技术 | 说明 |
|---|------|------|
| 框架 | Next.js 16 (App Router) + React 19 | Turborepo 单体仓库 |
| 数据库 | Supabase (PostgreSQL) | 10 张核心表 |
| LLM | DeepSeek API + Claude Agent SDK | OpenAI 兼容接口，双引擎切换 |
| UI | shadcn/ui (Base UI) + Tailwind CSS 4 | 20+ 基础组件 |
| 图表 | Recharts | 成本趋势、模型分布可视化 |
| 包管理 | pnpm 9 + Turborepo | apps/web + packages/shared |

## 架构概览

```
用户输入目标
    |
    v
[目标分解引擎] ── DeepSeek 分析 ──> 生成任务树 (2-6 个子任务)
    |
    v
[任务调度器] ── 拓扑排序 ──> 分层：同层并行，跨层串行
    |
    v
[员工匹配器] ── 按 worker_type 匹配 ──> 复用空闲实例 / 创建新实例
    |
    v
[代理执行器] ── DeepSeek 或 Claude Code ──> 流式日志 + 成本计量
    |
    v
[工作台 UI] ── SSE 实时推送 ──> 日志面板 + 浏览器 + MD 编辑器
```

## 已实现功能

### 1. 大管家调度台 (`/dispatch`)

自然语言目标输入，调用 DeepSeek 自动分解为结构化任务树。

- 输入任意目标文本，AI 分析后生成 2-6 个子任务
- 自动识别任务间依赖关系，构建 DAG
- 根据任务描述匹配最合适的员工类型
- 任务树可视化预览，确认后一键执行

**核心实现**：`lib/dispatch/goal-decomposer.ts` 通过 Prompt Engineering 让 LLM 输出结构化 JSON，`execution-engine.ts` 基于拓扑排序实现分层并行调度。

### 2. 任务管理台 (`/tasks`)

全局任务监控看板，5 秒轮询自动刷新。

- 按目标分组展示所有任务，支持状态过滤（全部 / 进行中 / 完成 / 失败）
- 目标卡片显示进度条和任务统计
- 点击任务打开全屏工作台 Dialog
- 支持运行中任务的实时中断

### 3. 工作台 (`/workspace`)

全屏 Dialog 工作台，左右分栏布局：

```
+---------------------------+----------------------------+
|                           |  [浏览器]  [文档]          |
|   行动日志                |                            |
|   (实时 SSE 流)           |   iframe / MD 编辑器       |
|                           |                            |
|   > 任务开始...           |                            |
|   > 思考中...             |                            |
|   > 打开页面 (可点击)     |                            |
|   > 完成                  |                            |
+---------------------------+----------------------------+
```

- **左侧**：实时日志流，支持 7 种日志类型（text / tool_start / tool_end / thinking / artifact / error / system）
- **右侧**：工具面板，Tab 切换浏览器和文档
  - **浏览器面板**：iframe 内嵌，URL 栏 + 刷新 + 加载状态
  - **文档面板**：`@uiw/react-md-editor`，执行中只读预览，完成后可编辑
- Agent 响应中的 URL 和 Markdown 自动产生 artifact 日志，驱动工具面板实时切换

### 4. 员工市场 (`/market`)

员工模板的全生命周期管理。

- **市场广场**：浏览内置 + 社区模板，搜索、分类筛选、一键克隆
- **我的员工**：自建模板列表，支持编辑 / 归档 / 删除
- **Skill 库**：可复用技能模块，支持自定义创建
- **创建向导** (`/market/create`)：6 步引导式创建
  1. 基本信息（名称 / 头像 / 分类 / 描述）
  2. 引擎选择（DeepSeek / Claude Code）+ 模型配置
  3. MCP Server 配置
  4. 技能选择（从 Skill 库勾选）
  5. Prompt 编辑（系统提示 / 风格人设 / 约束规则 / 工作指南）
  6. 测试执行（输入测试指令，实时验证）
- **版本管理**：每次更新自动递增版本号，保存历史快照

### 5. 成本控制台 (`/cost`)

精确到单次 LLM 调用的成本追踪。

- 总成本 / 总 Token 数概览卡片
- 按模型成本分布柱状图
- 按员工成本排行榜
- 日成本趋势折线图
- 成本告警：支持 task / worker / goal / global 四级作用域，warn / pause / terminate 三种动作

**计费模型**：

| 引擎 | 输入 | 输出 |
|------|------|------|
| DeepSeek (deepseek-chat) | $0.27/1M tokens | $1.10/1M tokens |
| Claude Sonnet | $3.0/1M tokens | $15.0/1M tokens |

### 6. 经营汇报 (`/report`)

AI 自动生成结构化经营简报。

- 支持日报（24h）/ 周报（7 天）/ 月报（30 天）
- 报告内容：概述总结、核心指标表、目标完成情况、成本分析、问题与建议
- Markdown 渲染，支持历史报告回顾

## 项目结构

```
infonedemo/
├── apps/web/
│   ├── src/
│   │   ├── app/
│   │   │   ├── (dashboard)/
│   │   │   │   ├── dispatch/        # 调度台
│   │   │   │   ├── tasks/           # 任务管理
│   │   │   │   ├── workspace/       # 工作台
│   │   │   │   ├── market/          # 员工市场
│   │   │   │   ├── cost/            # 成本控制
│   │   │   │   └── report/          # 经营汇报
│   │   │   └── api/
│   │   │       ├── goals/           # 目标 CRUD + 执行
│   │   │       ├── tasks/           # 任务详情 + 日志流
│   │   │       ├── workers/         # 员工管理
│   │   │       ├── templates/       # 模板 CRUD + 克隆 + 版本
│   │   │       ├── skills/          # 技能库
│   │   │       ├── cost/            # 成本统计
│   │   │       └── reports/         # 报告生成
│   │   ├── components/
│   │   │   ├── ui/                  # shadcn/ui 基础组件 (20+)
│   │   │   ├── workspace/           # 工作台组件
│   │   │   ├── tasks/               # 任务管理组件
│   │   │   ├── dispatch/            # 调度组件
│   │   │   ├── market/              # 市场组件
│   │   │   ├── cost/                # 成本图表
│   │   │   └── report/              # 报告组件
│   │   ├── lib/
│   │   │   ├── agent/               # 代理执行引擎
│   │   │   │   ├── agent-runner.ts      # 路由层 (DeepSeek / Claude)
│   │   │   │   ├── claude-code-runner.ts # Claude Agent SDK 执行器
│   │   │   │   ├── agent-manager.ts     # 并发管理 (最大 5 个)
│   │   │   │   └── cost-tracker.ts      # 成本追踪 (500ms 批量写入)
│   │   │   ├── dispatch/            # 目标分解 + 调度
│   │   │   │   ├── goal-decomposer.ts   # LLM 任务分解
│   │   │   │   ├── execution-engine.ts  # 拓扑排序 + 分层并行
│   │   │   │   └── task-matcher.ts      # 员工匹配
│   │   │   ├── llm/client.ts        # DeepSeek API 客户端
│   │   │   └── supabase/            # Supabase 客户端
│   │   └── types/database.ts        # 全局类型定义
│   └── supabase/migrations/         # 数据库 DDL
└── packages/shared/                  # 共享库 (可扩展)
```

## 数据库设计

10 张核心表：

| 表 | 说明 | 关键字段 |
|---|------|---------|
| `goals` | 用户目标 | original_input, status, task_tree, total_cost_usd |
| `tasks` | 子任务 | goal_id, status, worker_id, dependencies[], cost_usd |
| `workers` | 员工实例 | worker_type_id, status, current_task_id |
| `worker_types` | 员工模板 | engine, model, system_prompt, soul_md, skills[] |
| `task_logs` | 实时日志 | task_id, log_type, content, metadata (JSONB) |
| `cost_records` | 成本明细 | model, input_tokens, output_tokens, cost_usd |
| `cost_alerts` | 成本告警 | scope, threshold_usd, action |
| `reports` | 经营报告 | report_type, content_md, metrics |
| `template_versions` | 模板版本 | template_id, version, snapshot (JSONB) |
| `skills` | 技能库 | name, content, trigger_conditions |

## API 路由

| 方法 | 路由 | 说明 |
|------|------|------|
| POST | `/api/goals` | 创建目标 + AI 分解任务 |
| GET | `/api/goals` | 目标列表（含任务统计） |
| GET | `/api/goals/[id]` | 目标详情 + 任务列表 |
| POST | `/api/goals/[id]/execute` | 启动目标执行 |
| GET | `/api/tasks/[id]` | 任务详情 |
| GET | `/api/tasks/[id]/stream` | SSE 实时日志流 |
| GET | `/api/tasks/[id]/logs` | 历史日志 |
| POST | `/api/tasks/[id]/stop` | 中断任务 |
| GET/POST | `/api/templates` | 模板 CRUD |
| POST | `/api/templates/[id]/clone` | 克隆模板 |
| GET | `/api/templates/[id]/versions` | 版本历史 |
| GET/POST | `/api/skills` | 技能 CRUD |
| GET | `/api/workers` | 员工列表 |
| GET | `/api/cost/summary` | 成本汇总 |
| POST | `/api/reports/generate` | 生成经营报告 |

## 快速开始

```bash
# 克隆仓库
git clone https://github.com/Bonnie978/infonedemo.git
cd infonedemo

# 安装依赖
pnpm install

# 配置环境变量
cp apps/web/.env.example apps/web/.env.local
# 填写 DEEPSEEK_API_KEY 和 Supabase 凭证

# 启动开发服务器
pnpm dev

# 访问 http://localhost:3000/dispatch
```

### 环境变量

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# DeepSeek
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
```

## 关键设计决策

- **双引擎架构**：`agent-runner.ts` 根据 `workerType.engine` 分发，DeepSeek 走 OpenAI 兼容接口低成本执行，Claude Code 走 Agent SDK 支持工具调用
- **拓扑排序调度**：任务按依赖关系构建 DAG，BFS 分层后同层 `Promise.all` 并行，跨层串行
- **批量日志写入**：`CostTracker` 和 `flushLogs` 均采用 500ms 定时批量刷新，减少 DB 写入频率
- **SSE 日志流**：`/api/tasks/[id]/stream` 轮询 task_logs 表推送增量日志，避免依赖 Supabase Realtime 的客户端直连限制
- **Artifact 驱动工具面板**：复用 task_logs 的 artifact 类型 + metadata 字段传递 URL / Markdown，无需额外数据表
