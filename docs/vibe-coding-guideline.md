# 平台 SRE 团队 Vibe Coding 研发指南

> 面向 20 人左右，使用 Claude Code 作为主要 AI 编码工具，采用 GitLab 进行 Issue、MR 和分支管理的研发团队。
>
> 版本：v2.5
>
> 日期：2026-05-06

---

## 目录

1. [核心理念](#1-核心理念)
2. [AI 工具和项目工程配置总览](#2-ai工具和项目工程配置总览)
3. [AI 工具配置说明](#3-ai工具配置说明)
4. [项目工程配置说明](#4-项目工程配置说明)
5. [快速开始](#5-快速开始)
6. [参考文档](#6-参考文档)

---

## 1. 核心理念

### 1.1 配置原则

本规范遵循两大类设计原则：

#### 1.1.1 AI 工具配置原则

**1) 极简敏捷（Minimal Viable Guardrails）**
AI 配置文件只保留每次会话都必须加载的高频上下文、团队强约束和禁区；低频流程、长文档、专项规范应放入 docs、rules 或 skills，通过路径引用或按需加载。

**2) 技术栈隔离（Tech Stack Isolation）**
对于单体仓库项目，不同模块可能使用不同技术栈。通过在模块目录放置独立的 `CLAUDE.md`，实现**就近生效**，避免全局规则污染局部上下文。

#### 1.1.2 项目工程配置原则

**1) 最小化原则**
只保留必须的工程配置，避免过度工程化。每个配置文件都应该有明确的存在价值，不为了"规范"而配置。

**2) 结构清晰原则**
工程配置文件应同时服务 AI 和人，设计时优先保证结构清晰、语义明确、可被 AI 准确解析，同时保持人类可读性。

**3) 渐进式原则**
项目配置应该随项目演进逐步完善，不追求一步到位。先跑起来，再优化。

### 1.2 AI 协作基本立场

AI 是主要开发者，人是最终责任人、审查者和关键决策者：

**AI 的角色**：

- 主要代码编写者
- 配置文件的主要使用者和维护者
- 需要明确的背景和边界来正确执行任务

**人的角色**：

- 监督者：开发者应对 AI 生成的代码承担最终审查责任
- 决策者：做出关键技术和业务决策
- 纠错者：发现 AI 偷懒（删测试、写假实现、跳过异常处理）必须纠正

**核心认知**：AI 产出代码的最终责任属于提交者（人）。

## 2. AI 工具和项目工程配置总览

### 2.1 配置分层总览

个人配置不入项目 Git 仓库，团队配置由项目负责人在公共仓库中维护。

#### 2.1.1 AI 工具主要配置清单

工具配置分层模型

```
用户级（~/）          → 个人交互偏好（语言、风格等）
  ↓ 继承
项目级（project/）    → 团队底线规则（架构、安全、测试等）
  ↓ 继承
模块级（<module>/）   → 模块级别技术栈隔离规则（单体仓库各模块技术栈不同），就近生效
```

```text
（用户级）~/
└── .claude/
    ├── CLAUDE.md        ← 【建议】全局个人偏好，定义个人沟通风格和常用工具配置
    ├── settings.json    ← 【建议】全局设置，控制个人权限和默认行为
    ├── skills/          ← 【可选】提供个人领域知识和专业能力扩展
    ├── commands/        ← 【可选】个人 slash commands，预设常用操作命令
    └── agents/          ← 【可选】个人 subagents，专用 Agent 角色定义
```

```text
（项目级）project/
├── CLAUDE.md              ← 【必须】Claude Code 进入项目时读取的上下文入口
├── AGENTS.md              ← 【可选】定义跨工具通用的 Agent 行为规范
├── .claude/
│   ├── rules/                 ← 【可选】团队共享规则文件，存放测试、安全、代码风格、发布等专项规范
│   ├── settings.json          ← 【建议】权限控制与 Hook 配置，定义允许/禁止的操作
│   ├── settings.local.json    ← 【可选】本地权限配置（如 Docker/数据库访问）
│   ├── skills/                ← 【可选】提供团队共享的领域知识和专业能力扩展
│   ├── commands/              ← 【可选】团队共享 slash commands，预设常用操作命令
│   ├── agents/                ← 【可选】项目级 subagent 定义，专用 Agent 角色
│   └── hooks/                 ← 【可选】工具调用前后拦截脚本，自动格式化/高危命令拦截
│
└── modules/<module>/
           └── CLAUDE.md              ← 【可选】单体仓库模块级别技术栈配置
```

#### 2.1.2 项目工程主要配置清单

```text
project/
├── README.md                       ← 【必须】项目说明与快速启动入口
├── CONTRIBUTING.md                 ← 【必须】团队贡献流程规范（分支策略、MR 要求、代码审查流程）
├── CHANGELOG.md                    ← 【必须】版本变更记录，方便回溯和生成 Release Notes
├── .env.example                    ← 【建议】环境变量示例，初始化和 CI/CD 部署必需
├── .gitignore                      ← 【必须】Git 忽略规则，避免提交敏感文件和构建产物
├── .gitlab/                        ← GitLab 工程治理（github类似）
│   ├── merge_request_templates/    ← 【建议】MR 描述模板
│   │   └── Default.md              ← 通用 MR 模板，AI 根据变更类型选择性填充
│   └── issue_templates/            ← 【建议】Issue 描述模板
│       ├── Default.md              ← 通用工程任务（技术债、重构、文档、配置等）
│       ├── Bug.md                  ← 缺陷修复，强调复现步骤和环境信息
│       └── Feature.md              ← 新增或优化需求，强调使用场景和预期效果
└── docs/                           ← 项目文档
    ├── ARCHITECTURE.md             ← 【必须】架构文档
    ├── DEPLOYMENT.md               ← 【建议】部署文档
    ├── SECURITY.md                 ← 【必须】安全策略
    ├── analysis/                   ← 【可选】源码分析文档，记录"现有代码是什么"
    │   └── module-xxx.md           ← 模块分析、调用关系、已知问题等
    ├── requirements/               ← 【可选】产品需求文档，需求是架构和开发的基础输入
    │   └── PRD-xxx.md              ← 产品需求文档，记录"要做什么"
    ├── design/                     ← 【可选】技术方案文档，与 ADR 互补
    │   └── xxx.md                  ← 技术方案，记录"如何实现"
    ├── ADR/xxx.md                  ← 【可选】架构决策记录，记录"为什么这样决策"
    ├── DEVELOPMENT.md              ← 【可选】本地开发指南
    ├── API_CONVENTIONS.md          ← 【可选】接口设计规范
    ├── DATA_MODEL.md               ← 【可选】数据模型定义
    ├── TESTING.md                  ← 【可选】测试策略与规范
    ├── CODE_STYLE.md               ← 【可选】编码风格指南
    └── ONBOARDING.md               ← 【可选】团队入职指南
```

### 2.2 用户级 vs 项目级的边界

| 性质                            | 放用户级 | 放项目级 |
| ------------------------------- | -------- | -------- |
| 个人沟通偏好（简洁/详细、语言） | ✅       | ❌       |
| 个人常用工具配置                | ✅       | ❌       |
| 项目代码规范                    | ❌       | ✅       |
| 项目架构与模块                  | ❌       | ✅       |
| 安全红线与禁止事项              | ❌       | ✅       |
| 分支/提交/MR 规范               | ❌       | ✅       |

## 3. AI 工具配置说明

### 3.1 Claude Code 配置

下面介绍 Claude Code 主要配置文件，更多信息请参考：[Claude Code Documentation](https://code.claude.com/docs/zh-CN/overview)。

#### 3.1.1 用户级 CLAUDE.md

**路径**：`~/.claude/CLAUDE.md`
**用途**：定义跨项目的通用规则，对当前用户下的所有项目生效。
**优先级**：**建议**。

**示例内容（引用[andrej-karpathy-skills CLAUDE.md](https://raw.githubusercontent.com/forrestchang/andrej-karpathy-skills/refs/heads/main/CLAUDE.md)）**

````markdown
# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
````

#### 3.1.2 项目级 CLAUDE.md

**路径**：`<project-root>/CLAUDE.md`
**用途**：Claude Code 进入项目时的入口文件，AI 必须遵守的底线规则。
**优先级**：**必须**。Claude Code 进入项目时读取的上下文入口，缺失则 AI 无法获知团队规范和项目背景。

**编写原则**：

1. **精简至上**：保持极度精简，强烈推荐控制在 60–200 行以内（部分团队目标 <60 行，硬上限建议不超过 300 行）。每增加一行都要自问：“如果去掉这一行，Claude 是否会犯错？”如果不会，就删除。
2. **指令明确**：使用明确、可执行的指令，优先记录项目特有、Claude 从代码或常识中无法推断的信息（特殊约定、禁忌事项、历史坑点）。
3. **结构清晰**：使用明确的标题和列表，分级组织规则用标题（##/###）拆分规则类型，便于 AI 快速定位和理解。
4. **文档路由**：采用渐进式披露，较长内容或详细文档放到 docs/、rules/ 等目录，在 CLAUDE.md 中用路径引用（如“测试时，请先阅读 rules/testing.md”）。
5. **持续迭代**：随项目演进持续更新，保持与实际代码的一致性。

**推荐的根目录 CLAUDE.md 结构**：

```markdown
- 项目速览（项目目标、核心价值）
- 技术栈（语言、框架、主要工具及版本）
- 常用开发命令（启动、构建、测试、Lint 等）
- 项目结构简述（关键目录作用）
- 规则引用（指向其他详细文档）
```

**填写与维护说明**：

- 项目初始化时创建，后续随项目演进持续更新；
- 只保留必须每次加载的关键信息，通用规则建议统一放到 `.claude/rules/` 目录管理；
- 像撰写高质量系统提示词一样精心打磨此文件。

#### 3.1.3 模块级 CLAUDE.md

**路径**：`<project-root>/modules/<module>/CLAUDE.md`
**用途**：解决单体仓库项目不同模块技术栈规范互斥问题。AI 进入对应模块目录时读取模块级别的 CLAUDE.md，就近生效。
**优先级**：**可选**。仅在单体仓库项目且各模块技术栈规范存在冲突时才需要。

**配置原则**：

1. **继承根级别配置**：模块级别配置继承根级别配置
2. **聚焦模块特定上下文**：只包含模块的技术栈、依赖关系、构建命令等
3. **就近生效**：AI 进入模块目录时自动读取模块级别配置

#### 3.1.4 AGENTS.md

**路径**：`<project-root>/AGENTS.md`
**用途**：作为跨 AI 编程工具共享的行为规范文件。不同工具对 AGENTS.md 的原生支持程度可能不同，落地前应确认具体工具是否会自动读取，或是否需要在工具配置中显式引用。
**优先级**：**可选**。具体内容请参考 [agents.md](https://agents.md/)。只使用 Claude Code 时，可不使用。

#### 3.1.5 .claude/settings.json

**路径**：`<project-root>/.claude/settings.json`
**用途**：Claude Code 权限控制与 Hook 配置。
**优先级**：**建议**。默认权限通常够用，但配置 Hook 可以在每次编辑后自动执行格式化 + lint，减少人工操作。

**核心配置项**：

| 配置项              | 说明                                     |
| ------------------- | ---------------------------------------- |
| `permissions.allow` | 允许的操作（读取、编辑、执行等）         |
| `permissions.deny`  | 禁止的操作（高危命令、敏感文件等）       |
| `hooks.PostToolUse` | 工具调用后执行的 Hook（如格式化 + lint） |
| `hooks.PreToolUse`  | 工具调用前执行的 Hook（如高危命令拦截）  |

#### 3.1.6 .claude/settings.local.json

**路径**：`<project-root>/.claude/settings.local.json`
**用途**：本地权限覆盖（如 Docker/数据库访问）。
**优先级**：**可选**。纯个人偏好，仅在需要覆盖团队共享配置的权限时才需要。

> ⚠️ 此文件包含个人本地配置，严禁提交。必须在 `.gitignore` 中加入：
>
> ```
> .claude/settings.local.json
> ```

#### 3.1.7 .claude/skills/skill-name

**路径**：`<project-root>/.claude/skills/<skill-name>`
**用途**：提供领域知识和专业能力扩展，增强 Claude Code 在特定领域的专业能力。
**优先级**：**可选**。通过提供领域知识，可以让 Claude Code 更好地理解业务背景和要求。

#### 3.1.8 .claude/commands/xxx.md

**路径**：`<project-root>/.claude/commands/`
**用途**：提供预设的 slash commands，标准化常用操作流程。
**优先级**：**可选**。通过预设命令可以标准化团队工作流，减少每次手动输入提示词的重复劳动。

#### 3.1.9 .claude/agents/xxx.md

**路径**：`<project-root>/.claude/agents/`
**用途**：项目级 subagent 定义，供 Claude Code 调用专用 Agent 完成特定任务。
**优先级**：**可选**。subagent 属于高级用法，仅在需要专用 Agent 角色时才需要。

#### 3.1.10 .claude/hooks/xxx.sh

**路径**：`<project-root>/.claude/hooks/`
**用途**：Claude Code 工具调用前后的拦截脚本。
**优先级**：**可选**。Hook 脚本属于进阶自动化，仅在需要自动格式化、高危命令拦截等场景时才需要。

## 4. 项目工程配置说明

在 AI 驱动的开发模式下，这些工程配置文件的主要使用者是 AI。AI 需要读取和理解这些文件来正确执行开发任务。人的角色转变为监督者和决策者，负责审查 AI 的产出和做出关键决策。

### 4.1 README.md

**路径**：`<project-root>/README.md`
**用途**：项目说明与快速启动入口，提供项目概览、技术栈和运行指引。AI 首次接触项目时以此文件建立全局认知。
**优先级**：**必须**。任何项目的第一入口，AI 和人都会首先读取此文件。

**内容提纲**：

```markdown
# 项目简介

## 项目概述

<!-- 背景、目标与适用场景，一段话让读者快速理解项目定位 -->

## 技术栈

<!-- 列出主要技术栈及版本，帮助 AI 理解技术约束 -->

## 快速开始

### 环境准备

<!-- 前置条件与依赖安装 -->

### 安装与配置

<!-- 项目初始化与配置步骤 -->

### 运行与构建

<!-- 本地开发运行、构建、测试的常用命令 -->

## 项目结构

### 目录树概览

<!-- 使用 tree 命令格式展示 -->

### 核心目录说明

<!-- 每个顶层目录的职责一句话说明 -->

## 核心功能说明

<!-- 简要列出主要功能模块，详细说明指向 ARCHITECTURE.md -->

## 相关文档链接

<!-- 指向 CONTRIBUTING.md、ARCHITECTURE.md 等其他文档 -->
```

### 4.2 CONTRIBUTING.md

**路径**：`<project-root>/CONTRIBUTING.md`
**用途**：团队贡献流程规范，定义分支策略、代码提交规范、MR 流程和代码审查要求。AI 遵循此规范生成符合团队标准的代码和提交信息。
**优先级**：**必须**。多人协作项目必须明确贡献流程，确保 AI 和人产出的代码与提交记录符合团队标准。

**内容示例**：

````markdown
# 贡献指南

## 如何贡献

### 分支策略

采用 Trunk-based + Release 分支模型：

- `main`：主干分支，始终保持可发布状态
- `release/<issue-id>-<version>`：发布分支，从 main 拉出，用于版本稳定化和发布准备，发布后合并回 main 并打 tag
- `feat/<issue-id>-<description>`：功能分支，从 main 拉出，完成后合并回 main
- `fix/<issue-id>-<description>`：修复分支，从 main 拉出，完成后合并回 main
- `chore/<issue-id>-<description>`：杂项分支，从 main 拉出，完成后合并回 main

规则：

- 分支命名格式为 `<type>/<issue-id>-<description>`，使用小写字母和连字符，如 `feat/123-user-auth`、`fix/456-login-error`、`release/789-1.2.0`
- 禁止直接向 main 提交代码，必须通过 MR 合并
- 功能分支生命周期尽量短，合并后立即删除
- 保持 main 分支始终可部署
- release 分支的修复必须同步回 main

#### Issue 与 Worktree 协作

每个分支都应对应一个 Issue，分支命名中包含 Issue 编号便于追踪和管理。对于需要并行处理多个 Issue 的场景，建议每个 Issue 对应一个分支和一个 Worktree。

### 提交信息规范

遵循 [Conventional Commits](https://www.conventionalcommits.org/) 格式：

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

允许的 type：

| type       | 说明                               |
| ---------- | ---------------------------------- |
| `feat`     | 新功能                             |
| `fix`      | Bug 修复                           |
| `docs`     | 文档变更                           |
| `style`    | 代码格式调整（不影响逻辑）         |
| `refactor` | 代码重构（不新增功能、不修复 Bug） |
| `perf`     | 性能优化                           |
| `test`     | 测试相关                           |
| `chore`    | 构建 / 工具 / 依赖变更             |
| `ci`       | CI 配置变更                        |
| `revert`   | 回退提交                           |

规则：

- description 使用祈使语气，如 `add feature` 而非 `added feature`
- scope 可选，用于说明影响范围
- 破坏性变更在 type 后加 `!`，如 `feat(api)!: change endpoint`

### MR 流程与要求

1. 从 main 创建功能分支
2. 开发完成后，确保通过所有测试和 lint 检查
3. 创建 MR，填写 MR 模板中的必填项
4. 至少一位团队成员审查通过后方可合并
5. 使用 Squash Merge 合并到 main，保持提交历史整洁
6. 合并后删除功能分支

MR 标题格式：`<type>(<scope>): <description>`（与提交信息规范一致）

## 代码审查

审查必检项：

- 代码逻辑正确性
- 是否引入安全风险（硬编码密钥、SQL 注入等）
- 是否符合项目代码风格
- 是否有充分的测试覆盖
- 是否有必要的文档更新

审查流程：

1. MR 创建后自动分配审查人
2. 审查人逐项检查必检项
3. 提出修改意见或批准
4. 作者根据意见修改并推送新提交
5. 审查人确认后批准合并

## 测试要求

- 所有新功能必须包含对应的测试用例
- Bug 修复必须包含回归测试
- 提交 MR 前确保本地通过全部测试
- CI 流水线自动运行测试，未通过不允许合并
````

### 4.3 CHANGELOG.md

**路径**：`<project-root>/CHANGELOG.md`
**用途**：版本变更记录，结构化记录每个版本的功能变更、修复和破坏性改动。AI 生成发布说明和版本升级建议时以此为参考。
**优先级**：**必须**。所有项目都应维护变更记录，确保版本演进可追溯，AI 辅助发布时也能准确描述变更内容。

**内容提纲**：

```markdown
# Changelog

## [Unreleased]

<!-- 已合并但尚未发布的变更 -->

## [x.y.z] - YYYY-MM-DD

<!-- 每个版本一个章节，按时间倒序排列 -->

### Added

<!-- 新增功能 -->

### Changed

<!-- 功能变更（非新增、非修复） -->

### Deprecated

<!-- 即将移除的功能 -->

### Removed

<!-- 已移除的功能 -->

### Fixed

<!-- Bug 修复 -->

### Security

<!-- 安全相关修复 -->
```

> 规则：遵循 [Keep a Changelog](https://keepachangelog.com/) 格式，变更分类使用 Added / Changed / Deprecated / Removed / Fixed / Security。

### 4.4 .env.example

**路径**：`<project-root>/.env.example`
**用途**：环境变量示例，列出项目所需的所有环境变量及其说明和默认值。AI 初始化项目环境和生成配置时以此为参考。
**优先级**：**建议**。项目初始化和 CI/CD 部署都需要知道项目依赖哪些环境变量。

**内容提纲**：

```text
# ===== 应用配置 =====
APP_NAME=your-app-name          # 应用名称
APP_ENV=development             # 运行环境：development | staging | production
APP_PORT=3000                   # 服务端口

# ===== 数据库配置 =====
DB_HOST=localhost               # 数据库地址
DB_PORT=5432                    # 数据库端口
DB_NAME=your-db-name            # 数据库名称
DB_USER=placeholder             # 数据库用户名
DB_PASSWORD=placeholder         # 数据库密码

# ===== 第三方服务 =====
API_KEY=your-api-key-here       # 第三方 API 密钥（仅填示例值）
```

> 规则：每次新增真实环境变量，**必须同步更新** `.env.example`。敏感值使用占位符，禁止填入真实密钥。

### 4.5 .gitignore

**路径**：`<project-root>/.gitignore`
**用途**：Git 忽略规则，指定不应纳入版本控制的文件和目录。AI 生成新文件时需检查此规则，避免误提交敏感文件和构建产物。
**优先级**：**必须**。避免提交敏感文件、构建产物和本地配置，是项目安全与整洁的底线。

**内容示例**：

```text
# === 依赖目录 ===
node_modules/
vendor/
.venv/
venv/
__pycache__/
.pip/
.bundle/
vendor/bundle/
cargo/registry/

# === 构建产物与临时文件 ===
dist/
build/
target/
out/
tmp/
temp/
.next/
.nuxt/
.cache/
*.egg-info/
*.pyc
*.pyo
*.class
*.jar
*.war
*.so
*.dylib
*.dll
*.exe
*.wasm

# === 环境变量文件 ===
.env*
!.env.example

# === IDE 与编辑器 ===
.vscode/
.idea/
*.swp
*.swo
*~
.project
.classpath
.settings/

# === AI 工具配置 ===
.trae/
.cursor/
.copilot/
.claude/settings.local.json
.codex/
.aider*

# === 操作系统文件 ===
.DS_Store
.DS_Store?
Thumbs.db
ehthumbs.db
Desktop.ini

# === 日志文件 ===
*.log
logs/
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# === 测试与覆盖率 ===
coverage/
.nyc_output/
htmlcov/
.coverage
*.lcov

# === 其他 ===
*.bak
*.tmp
*.temp
*.pid
*.seed
*.pid.lock
```

> 规则：按类别分组并添加注释，方便团队成员理解和维护。

### 4.6 .gitlab/merge_request_templates/

**路径**：`<project-root>/.gitlab/merge_request_templates/`
**用途**：MR 描述模板，规范 MR 描述内容，确保变更信息完整可追溯。AI 生成 MR 描述时遵循此模板格式。MR 模板文件存放在仓库中，用于创建 MR 时自动填充描述内容。创建后的 MR 记录存储在 GitLab 平台中，不会作为新的文件提交到仓库。。
**优先级**：**建议**。标准化 MR 描述，提高代码审查效率。

**建议 1 个模板**：

**`Default.md内容提纲`（通用 MR 模板）**：

```markdown
## 变更说明

<!-- 请简要说明本次 MR 修改了什么 -->

## 关联 Issue

<!-- Closes # 或 Related to # -->

## 变更类型

- [ ] Feature
- [ ] Bugfix
- [ ] Refactor
- [ ] Docs
- [ ] Test
- [ ] Chore

## 测试说明

- [ ] 本地测试通过
- [ ] 测试环境验证通过
- [ ] 不涉及测试

<!-- 测试说明 -->

## 影响范围

<!-- 影响模块 -->
<!-- 是否影响数据库：是 / 否 -->
<!-- 是否影响配置：是 / 否 -->
<!-- 是否影响部署：是 / 否 -->

## 风险与回滚

<!-- 风险等级：低 / 中 / 高 -->
<!-- 主要风险： -->
<!-- 回滚方式： -->
<!-- 是否需要灰度发布：是 / 否 -->

## 监控与验证

<!-- 上线后观察哪些指标、日志、告警 -->

## Checklist

- [ ] 代码已自测
- [ ] 无明显调试代码
- [ ] 已更新必要文档
- [ ] 无敏感信息提交
```

### 4.7 .gitlab/issue_templates/

**路径**：`<project-root>/.gitlab/issue_templates/`
**用途**：Issue 描述模板，规范问题报告和功能请求的格式。AI 辅助排查问题时可快速定位关键信息。Issue 模板文件存放在仓库中，用于创建 Issue 时填充描述内容，创建后的 Issue 存储在 GitLab 中，不会在仓库中新增文件。Issue 的 Label、Milestone、Board 已覆盖 TODO.md 的主要能力，使用 Issue 管理任务后，通常不需要再维护 TODO.md。
**优先级**：**建议**。标准化问题报告格式，提高问题处理效率。

**建议 3 个模板**：

**`Default.md内容提纲`（通用工程任务）**：

```markdown
## 任务描述

<!-- 请简要说明要完成的事项 -->

## 背景说明

<!-- 为什么需要做这个任务 -->

## 任务范围

<!-- 列出任务范围 -->

## 验收标准

- [ ]
- [ ]

## 相关资料

<!-- 相关文档、Issue、MR 或其他链接 -->
```

**`Bug.md内容提纲`（缺陷修复）**：

```markdown
## 问题描述

<!-- 请简要描述问题 -->

## 复现步骤

1.
2.
3.

## 当前结果

<!-- 实际发生了什么 -->

## 期望结果

<!-- 期望应该是什么 -->

## 环境信息

<!-- 环境：开发 / 测试 / 预发 / 生产 -->
<!-- 版本 / 分支 -->
<!-- 相关页面 / 接口 -->

## 附件信息

<!-- 截图、日志、报错信息或相关链接 -->

## 验收标准

- [ ] 问题已修复
- [ ] 已验证通过
```

**`Feature.md内容提纲`（新增或优化需求）**：

```markdown
## 需求描述

<!-- 请简要描述需要新增或优化的功能 -->

## 背景说明

<!-- 为什么需要这个需求 -->

## 需求范围

### 本次包含

- []

### 本次不包含

- []

## 验收标准

- [ ]
- [ ]

## 相关资料

<!-- 需求文档、设计稿、接口文档或其他链接 -->
```

> **说明**：Default 覆盖技术债、重构、文档、配置、依赖升级、测试补充、运维发布等工程任务。Bug 和 Feature 分别针对缺陷修复和需求开发。

### 4.8 docs/ARCHITECTURE.md

**路径**：`<project-root>/docs/ARCHITECTURE.md`
**用途**：架构文档，说明系统整体设计、模块关系和数据流向。AI 理解项目结构和生成跨模块代码时以此为上下文。
**优先级**：**必须**。多人协作项目必须维护架构文档，避免架构知识仅存在于个别人脑中，AI 也需要此文档来正确理解项目全貌。

**内容提纲**：

```markdown
# 系统架构

## 架构概览

<!-- 系统整体定位、核心设计思路与技术选型及理由 -->

## 系统架构图

<!-- 使用 Mermaid 或 PlantUML 绘制，描述组件关系 -->

## 模块划分与依赖关系

<!-- 核心模块与公共模块的职责边界，模块间的调用和依赖方向 -->

## 数据流

<!-- 核心业务的数据流转路径 -->

## 关键设计决策

<!-- 记录重要的架构决策及原因（详细决策可链接到 ADR 文档） -->

## 外部依赖

<!-- 第三方服务、API、中间件等 -->
```

### 4.9 docs/DEPLOYMENT.md

**路径**：`<project-root>/docs/DEPLOYMENT.md`
**用途**：部署文档，说明部署流程、环境配置和运维操作。AI 辅助部署和排查环境问题时遵循此文档。
**优先级**：**建议**。有独立部署流程的项目需要部署文档，SRE 团队强烈建议维护。

**内容提纲**：

```markdown
# 部署指南

## 环境要求

<!-- 运行时版本、系统依赖、网络要求等 -->

## 部署架构

<!-- 部署拓扑图，说明各环境的服务分布与网络关系 -->

## 部署流程

<!-- 首次部署、更新部署与回滚的操作步骤 -->

## 环境配置

<!-- 关键环境变量与配置文件说明（详细变量列表指向 .env.example） -->

## 监控与告警

<!-- 部署后的健康检查和监控指标 -->

## 常见问题排查

<!-- 部署过程中的常见问题及解决方案 -->
```

### 4.10 docs/SECURITY.md

**路径**：`<project-root>/docs/SECURITY.md`
**用途**：安全策略，说明安全要求、敏感信息管理和漏洞报告流程。生成代码时遵循此安全规范，避免引入安全风险。
**优先级**：**必须**。SRE 团队必须维护。

**内容提纲**：

```markdown
# 安全策略

## 安全规范

### 敏感信息管理

<!-- 密钥、凭证、PII 数据的处理规则 -->

### 依赖安全

<!-- 第三方依赖的安全审查要求和更新策略 -->

### 认证与授权

<!-- 访问控制的基本要求和实现规范 -->

## 漏洞报告与响应

<!-- 漏洞报告流程、响应时间承诺与安全更新发布机制 -->

## AI 编码安全红线

- 禁止生成、提交或打印真实密钥
- 禁止绕过认证、鉴权、审计逻辑
- 禁止为了通过测试删除安全校验
```

### 4.11 其他文档 docs/xxx.md

**路径**：`<project-root>/docs/xxx.md`
**用途**：接口设计规范、数据模型定义等文档，按需引入。
**优先级**：**可选**。

- analysis/module-xxx.md：源码分析文档，记录"现有代码是什么"，包括模块分析、调用关系、已知问题等，是历史项目引入 AI 的基础输入
- requirements/PRD-xxx.md：产品需求文档，记录"要做什么"，是架构和开发的基础输入
- design/xxx.md：技术方案文档，记录"如何实现"，与 ADR 互补
- ADR/xxx.md：架构决策记录，记录"为什么这样决策"
- DEVELOPMENT.md：本地开发指南
- API_CONVENTIONS.md：接口设计规范
- DATA_MODEL.md：数据模型定义
- TESTING.md：测试策略与规范
- CODE_STYLE.md：编码风格指南
- ONBOARDING.md：团队入职指南

> **说明**：`analysis/` → `requirements/` → `design/` → `ADR/` 形成完整链路：理解现状 → 需求 → 方案 → 决策。

## 5. 快速开始

### 5.1 新建项目最小配置集

#### 5.1.1 配置结构

```text
project/
├── CLAUDE.md
├── README.md
├── CONTRIBUTING.md
├── CHANGELOG.md
├── .gitignore
└── docs/
   ├── ARCHITECTURE.md
   └── SECURITY.md
```

**说明**：

- **极简配置**：只保留必须项，快速启动
- **后续演进**：按需增补其他文档

#### 5.1.2 项目启动（AI 可以大量介入）

```
阶段 1：架构设计
  - 需求分析，生成架构文档、模块划分、接口定义等

阶段 2：脚手架生成
  - 基于架构设计文档进行项目初始化，生成项目结构、基础配置、公共模块等

阶段 3：功能开发
  - 按照模块\功能，进行开发
```

### 5.2 历史项目引入步骤

#### 5.2.1 配置结构

历史项目最小配置集与新建项目配置一致，后续可按需引入其他文档。

#### 5.2.2 引入阶段（AI 逐步介入）

```
阶段 1：项目摸底
  - 梳理模块职责、调用关系、已知问题 → docs/analysis/
  - 识别高风险区域 → CLAUDE.md

阶段 2：安全网建立
  - 确保 CI 可用（可构建、可运行）
  - 关键路径冒烟测试，建立回归基线
  - 建立部署回滚方案

阶段 3：信任构建
  - 在非高风险区域小规模改动，测试后上线

阶段 4：正常开发
  - 参考新项目启动，进行开发
```

**高风险区域标记示例（阶段 1 产出，写入 CLAUDE.md）**：

```markdown
## ⚠️ 高风险区域（禁止直接修改，需人工 Review + 负责人审批）

- `src/main/java/com/xxx/payment/` 支付核心模块，有并发问题未解决
- `src/main/java/com/xxx/auth/` 鉴权模块，历史遗留逻辑复杂
- `UserService.java` 第 300-500 行 已知有状态不一致问题，正在排查
- 所有 `*Migration*.java` 数据迁移脚本，禁止直接修改
```

## 6. 参考文档

### 6.1 官方文档

- [Claude Code Documentation](https://code.claude.com/docs/zh-CN/)
- [GitLab Documentation](https://docs.gitlab.com/user/)
- [GitHub Documentation](https://docs.github.com/en)

### 6.2 工程实践参考

- [GitHub Flow](https://docs.github.com/en/get-started/quickstart/github-flow)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Keep a Changelog](https://keepachangelog.com/)
- [agents.md](https://agents.md/)

### 6.3 相关工具

- [asdf](https://asdf-vm.com/) - 多语言版本管理器
- [mise](https://mise.jdx.dev/) - 开发环境管理器
