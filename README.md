# Infone — AIP-Powered Agent Colony

自然语言驱动的 AI Agent 协作平台。基于 **AIP (Agent Interaction Protocol)** 通信协议和 **Ants** 多 Agent 容器化架构设计，实现 Queen 调度 + Worker 并行执行 + 治理审批 + 全链路可观测。

## 架构概览

```
┌─────────────────────────────────────────────────────────────────┐
│  Infone (Next.js 16)                                            │
│                                                                 │
│  ┌──────────────┐   AIP消息    ┌──────────────────────┐         │
│  │  用户输入     │ ──────────→ │  Queen (蚁后)         │         │
│  │  POST /api/   │             │  · 目标分解           │         │
│  │  instruction  │             │  · DAG 拓扑调度       │         │
│  └──────────────┘             │  · 治理审批检查       │         │
│                                └──────┬───────────────┘         │
│                         AIP assign_task│                        │
│                  ┌──────────────┬──────┴──────────┐             │
│                  ▼              ▼                  ▼             │
│           ┌───────────┐  ┌───────────┐     ┌───────────┐       │
│           │ Worker     │  │ Worker     │     │ Worker     │     │
│           │ 通用助手   │  │ 研究员     │     │ 文档写手   │     │
│           │ DeepSeek   │  │ Claude Code│     │ Claude Code│     │
│           │ POST /aip  │  │ POST /aip  │     │ POST /aip  │     │
│           │ GET /status│  │ GET /status│     │ GET /status│     │
│           └──────┬────┘  └──────┬────┘     └──────┬────┘       │
│                  │              │                  │             │
│                  └──────────────┴──────────────────┘             │
│                         AIP report_result                       │
│                                │                                │
│                  ┌─────────────▼─────────────┐                  │
│                  │  Dashboard UI              │                  │
│                  │  · Colony 拓扑              │                  │
│                  │  · 任务审批/监控            │                  │
│                  │  · 成本分析                 │                  │
│                  │  · 经营报告                 │                  │
│                  └───────────────────────────┘                  │
└─────────────────────────────────────────────────────────────────┘
```

## 核心理念（来自 AIP + Ants）

| 概念 | 来源 | 在 Infone 中的实现 |
|------|------|-------------------|
| **AIP 消息信封** | [AIP Protocol](https://github.com/phanhom/aip) | `lib/aip/types.ts` — 标准化 message_id, from, to, action, trace_id |
| **Agent Card 发现** | AIP GET /v1/status | `GET /api/status?scope=colony` — 每个 Agent 自描述 skills、engine、status |
| **Queen 调度** | [Ants](https://github.com/phanhom/ants) Queen 容器 | `lib/queen/queen.ts` — 接收指令、分解目标、分配任务 |
| **Worker 自治** | Ants Worker 容器 | `lib/worker/worker-runtime.ts` — 每个 Worker 独立处理 AIP 消息 |
| **AIP Router** | Ants container-to-container | `lib/aip/router.ts` — 本地路由 + 远程 HTTP 双模式 |
| **治理层** | AIP governance | authority_weight, requires_approval, constraints |
| **Trace 可观测性** | AIP/Ants trace_id | `lib/aip/trace.ts` — trace_id 贯穿全链路 |
| **配置驱动拓扑** | Ants configs/agents/*.yaml | `configs/agents/index.ts` — 添加/删除 Agent 仅需改配置 |
| **SSE 流式** | AIP SSE-by-default | `POST /api/aip` Accept: text/event-stream |

## 技术栈

| 层 | 技术 | 说明 |
|---|------|------|
| 框架 | Next.js 16 (App Router) + React 19 | Turborepo 单体仓库 |
| 协议 | AIP v1.0 | Agent 通信标准 |
| 架构 | Ants (Queen + Workers) | 多 Agent 协作 |
| 数据库 | MySQL 8.0 (Docker) | 12 张核心表，自动建库建表 |
| LLM | DeepSeek API + Claude Agent SDK | 双引擎切换 |
| UI | shadcn/ui (Base UI) + Tailwind CSS 4 | 20+ 基础组件 |
| 图表 | Recharts | 成本趋势可视化 |
| 包管理 | pnpm 9 + Turborepo | apps/web |

## 功能模块

### 1. Queen 调度台 (`/dispatch`)
- 自然语言目标输入
- Queen 自动分解为 2-6 个子任务 (DAG)
- 治理审批：高风险/高成本任务需要人工批准
- 确认后通过 AIP 协议分配给 Worker 并行执行
- 历史目标列表 + 点击进入详细 Trace

### 1.1 目标详情 (`/dispatch/[id]`)
- 完整 Trace 时间线 (AIP 消息 + trace events + 系统日志)
- 任务列表 — 点击任何任务展开 Trace Drawer
- 统计卡片：成本、tokens、事件数、任务进度

### 1.2 Trace Observatory (`/trace`)
- 全局 Trace 列表 — 所有带 trace_id 的目标
- 状态筛选 (全部 / 执行中 / 已完成 / 失败)
- 每行显示：任务进度条、成本、token 消耗、相对时间
- 点击任意行 → 跳转到目标详情页

### 2. Worker 工作台 (`/workspace`)
- 全屏 Dialog 实时监控
- SSE 日志流 (7 种日志类型)
- 浏览器面板 + Markdown 编辑器
- 支持 `input_required` 状态下的人机交互

### 3. Colony 拓扑 (`/colony`)
- Queen + Workers 拓扑可视化
- AIP Agent Card 展示 (skills, engine, model, status)
- 实时容量/负载监控
- 等效于 Ants 的 `GET /status?scope=colony`

### 4. 成本控制台 (`/cost`)
- 精确到单次 LLM 调用的成本追踪
- 按模型/Worker 成本分布图
- 日成本趋势折线图
- AIP constraints 预算控制

### 5. 经营汇报 (`/report`)
- AI 自动生成日报/周报/月报
- 结构化 Markdown 渲染

## AIP API 端点

| 方法 | 路由 | 说明 | 对应 AIP/Ants |
|------|------|------|-------------|
| POST | `/api/aip` | AIP 消息端点 (JSON/SSE) | POST /v1/aip |
| GET | `/api/status` | Colony 状态与 Agent 发现 | GET /v1/status |
| POST | `/api/instruction` | 用户指令入口 | POST /instruction |
| POST | `/api/workers/[id]/aip` | Worker AIP 端点 | Worker POST /aip |
| GET | `/api/workers/[id]/status` | Worker Agent Card | Worker GET /status |
| POST | `/api/tasks/[id]/approve` | 治理审批 | AIP governance |

### Trace API

| 方法 | 路由 | 说明 |
|------|------|------|
| GET | `/api/traces` | 全局 Trace 列表 (带任务统计) |
| GET | `/api/goals/[id]/trace` | 目标完整 Trace (timeline + 统计) |
| GET | `/api/tasks/[id]/trace` | 单任务 Trace (logs + AIP messages) |

### 兼容 API

| 方法 | 路由 | 说明 |
|------|------|------|
| POST | `/api/goals` | 创建目标 + Queen 分解 |
| GET | `/api/goals` | 目标列表 |
| POST | `/api/goals/[id]/execute` | Queen 启动执行 |
| GET | `/api/tasks/[id]` | 任务详情 |
| GET | `/api/tasks/[id]/stream` | SSE 日志流 |
| POST | `/api/tasks/[id]/stop` | 中断任务 |
| GET | `/api/workers` | Worker 列表 |
| GET | `/api/cost/summary` | 成本汇总 |
| POST | `/api/reports/generate` | 生成报告 |

## 项目结构

```
infonedemo/
├── config.json                   # 唯一配置文件
├── apps/web/
│   ├── src/
│   │   ├── app/
│   │   │   ├── (dashboard)/
│   │   │   │   ├── dispatch/          # Queen 调度台
│   │   │   │   ├── workspace/         # Worker 工作台
│   │   │   │   ├── colony/            # Colony 拓扑 (NEW)
│   │   │   │   ├── cost/              # 成本控制
│   │   │   │   └── report/            # 经营汇报
│   │   │   └── api/
│   │   │       ├── aip/               # AIP 消息端点 (NEW)
│   │   │       ├── status/            # Colony 状态端点 (NEW)
│   │   │       ├── instruction/       # 用户指令端点 (NEW)
│   │   │       ├── goals/             # 目标 (使用 Queen)
│   │   │       ├── tasks/             # 任务 + 审批 (NEW)
│   │   │       ├── workers/           # Worker + AIP/status (NEW)
│   │   │       ├── cost/
│   │   │       └── reports/
│   │   ├── components/
│   │   │   ├── ui/                    # shadcn/ui
│   │   │   ├── dispatch/             # Queen 调度组件
│   │   │   ├── workspace/            # 工作台组件
│   │   │   ├── cost/                 # 成本图表
│   │   │   ├── report/               # 报告组件
│   │   │   ├── colony-status-badge   # Colony 状态徽章 (NEW)
│   │   │   └── sidebar               # 导航栏 (AIP 风格)
│   │   ├── configs/
│   │   │   └── agents/               # Agent 拓扑配置 (NEW)
│   │   ├── lib/
│   │   │   ├── aip/                  # AIP 协议层 (NEW)
│   │   │   │   ├── types.ts              # 消息信封、Agent Card、治理
│   │   │   │   ├── message.ts            # 消息构建器
│   │   │   │   ├── router.ts             # AIP 路由 (本地+远程)
│   │   │   │   ├── trace.ts              # 链路追踪
│   │   │   │   └── bootstrap.ts          # 启动注册
│   │   │   ├── queen/                # Queen 模块 (NEW)
│   │   │   │   ├── queen.ts              # Queen 编排器
│   │   │   │   ├── decomposer.ts         # 目标分解
│   │   │   │   └── scheduler.ts          # DAG 调度器
│   │   │   ├── worker/               # Worker 模块 (NEW)
│   │   │   │   ├── worker-runtime.ts     # Worker AIP 运行时
│   │   │   │   └── registry.ts           # Worker 注册与发现
│   │   │   ├── config.ts             # 统一配置加载器 (NEW)
│   │   │   ├── agent/                # 底层执行引擎
│   │   │   ├── llm/                  # LLM 客户端
│   │   │   └── db.ts                 # MySQL 连接池 + 查询助手
│   │   └── types/database.ts         # 类型 (含 AIP 扩展)
│   │   │   └── schema.ts              # 自动建表 (CREATE IF NOT EXISTS)
└── pnpm-workspace.yaml
```

## 数据库设计

MySQL 8.0，12 张核心表，启动时自动建库建表（无需手动执行 migration）：

| 表 | 说明 |
|---|------|
| `goals` | 用户目标 (trace_id, authority_weight) |
| `tasks` | 子任务 (AIP agent_id, approval, constraints) |
| `workers` | Worker 实例 |
| `worker_types` | Worker 模板 (Agent Card 字段) |
| `task_logs` | 实时日志 |
| `cost_records` | 成本明细 |
| `cost_alerts` | 成本告警 |
| `reports` | 经营报告 |
| `artifacts` | 中间产物 |
| `aip_messages` | AIP 协议消息日志 |
| `trace_events` | 结构化链路追踪 |
| `approval_records` | 治理审批记录 |

## 快速开始

```bash
# 克隆仓库
git clone <repo-url>
cd infonedemo

# 安装依赖
pnpm install

# 编辑 config.json，填写 mysql / llm 凭证

# 启动开发服务器
pnpm dev

# 访问 http://localhost:21000/dispatch
```

### 配置 — `config.json`

所有密钥和拓扑配置集中在一个 JSON 文件中，不再使用 `.env`：

```jsonc
{
  "mysql": { "host": "127.0.0.1", "port": 21001, "user": "infone", "password": "infone", "database": "infone" },
  "llm": {
    "deepseek": { "api_key": "…", "base_url": "https://api.deepseek.com" },
    "anthropic": { "api_key": "…" }
  },
  "ants": {
    "max_concurrent_agents": 5,
    "trace_log": true,
    "docker_mode": false,
    "worker_urls": { "worker-assistant": "http://worker-assistant:8000" },
    "auto_spawn": false,
    "image": "infone:latest",
    "colony_network": "infone_colony",
    "queen_url": "http://queen:21000"
  }
}
```

> 优先级: `process.env` override > `config.json` > 内置默认值。
> 浏览器客户端仍通过 Next.js 内建的 `NEXT_PUBLIC_*` 环境变量注入（build time）。

## Docker

### Compose（完整 Colony）

```bash
# 编辑 config.json 填写 keys
docker compose build
docker compose up -d
open http://localhost:21000/colony
```

| Service | Port | 说明 |
|---------|------|------|
| mysql | 21001 | MySQL 8.0 数据库 |
| queen | 21000 | Next.js dashboard + Queen 编排器 |
| worker-assistant | 21002 | 通用助手 (DeepSeek) |
| worker-researcher | 21003 | 研究员 (Claude) |
| worker-writer | 21004 | 文档写手 (Claude) |

### Auto-Spawn（Ants 模式）

只启动 Queen，她会通过 Docker socket 自动生出所有 Worker：

```bash
docker build -t infone .
# 在 config.json 中设置 ants.auto_spawn: true
docker run -p 21000:21000 \
  -v $(pwd)/config.json:/app/config.json:ro \
  -v /var/run/docker.sock:/var/run/docker.sock \
  infone
```

Queen 读取 agent 配置，为每个 Worker 创建独立容器，通过 AIP 协议通信。

### 单镜像双角色

与 Ants 相同：一个镜像，角色由 `AGENT_ROLE` 决定。

```bash
# Queen
docker run -e AGENT_ROLE=queen -p 21000:21000 infone

# Worker (手动)
docker run -e AGENT_ROLE=worker -e AGENT_ID=worker-researcher -e PORT=8000 infone
```

## 关键设计决策

- **单一配置源**：`config.json` 统一管理所有密钥和拓扑，告别 `.env` 散落
- **AIP 协议层**：所有 Agent 通信经过标准化 AIP 消息信封，支持本地函数调用和远程 HTTP 双模式
- **Queen-Worker 架构**：Queen 负责目标分解和任务调度，Worker 负责执行，职责分离
- **配置驱动拓扑**：添加/删除 Agent 仅需修改 `configs/agents/index.ts`
- **治理内建**：`authority_weight` + `requires_approval` + `constraints`，高风险任务需人工审批
- **全链路 Trace**：`trace_id` 从目标创建到任务完成贯穿始终
- **单镜像双角色**：一个 Docker 镜像，`AGENT_ROLE` 环境变量决定是 Queen 还是 Worker
- **Auto-Spawn**：Queen 通过 Docker socket 自动创建 Worker 容器，与 Ants 完全一致
