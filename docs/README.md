# docs 文档索引

## 1. 目录用途

本目录存放 `dsh-cctask` 的项目文档，按内容职责分类组织，包括需求、设计、开发、测试、部署、技术决策与 AI 研发规范。

文档内容遵循 [docs/ai/documentation-standards.md](ai/documentation-standards.md)。同一事实只保留一个权威位置，其他文档通过引用关联。

## 2. 目录结构

| 路径 | 职责 | 主要内容 |
| --- | --- | --- |
| [requirements/](requirements/README.md) | 需求文档 | [functional-requirements.md](requirements/functional-requirements.md)：功能与使用说明、规则、配置项与限制 |
| [design/](design/README.md) | 设计文档 | [architecture.md](design/architecture.md)（系统架构）、[security.md](design/security.md)（安全策略与安全设计）、[specs/](design/specs/README.md)（功能规格与迭代记录） |
| [development/](development/README.md) | 开发文档 | [dev-notes.md](development/dev-notes.md)（开发与验证笔记） |
| [testing/](testing/README.md) | 测试文档 | 当前测试状态与验证方式说明；规划补充测试计划与报告 |
| [deployment/](deployment/README.md) | 部署文档 | [deployment-guide.md](deployment/deployment-guide.md)：插件安装步骤与 npm 包发布步骤 |
| [decisions/](decisions/README.md) | 技术决策记录（ADR） | 5 项重要技术决策的背景、约束、决策依据与影响 |
| [ai/](ai/README.md) | AI 研发规范 | AI 原则、工作流、编码、测试、文档、安全与规范维护 |

根目录还维护 [README.md](../README.md)（项目总入口）、[AGENTS.md](../AGENTS.md)（AI 指令入口）、[CLAUDE.md](../CLAUDE.md)（项目上下文与关键约定）、[CONTRIBUTING.md](../CONTRIBUTING.md)（贡献流程）与 [CHANGELOG.md](../CHANGELOG.md)（版本变更记录）。

实际测试代码目录见 [tests/README.md](../tests/README.md)，协作模板见 [.github/README.md](../.github/README.md) 与 [.gitlab/README.md](../.gitlab/README.md)。

## 3. 文档分类规则

文档根据主要内容确定唯一存放位置：

- 系统/业务需要实现什么、功能规则、使用说明与限制 → `requirements/`。
- 系统如何设计、模块如何协作、安全如何设计、功能规格 → `design/`（规格放入 `design/specs/`）。
- 开发环境、构建方式、研发流程、迭代与验证笔记 → `development/`；环境要求与构建命令的权威来源仍是根目录 [README.md](../README.md)。
- 如何验证功能和质量、测试计划与测试记录 → `testing/`。
- 重要技术方案的选择背景、约束、决策与影响 → `decisions/`。
- AI 行为约束和研发要求 → `ai/`。
- 安装、升级、卸载与 npm 发布步骤 → `deployment/`；环境要求与构建命令的权威来源仍是根目录 [README.md](../README.md)。

如果一份文档涉及多个主题，按主要目的确定存放位置，其他文档通过引用关联。不得为了分类完整创建无实际用途的空目录。

## 4. 文件命名与模板

- 文档文件名使用小写英文与带连字符的主题名（例：`functional-requirements.md`、`architecture.md`、`0001-single-chunk-client-bundle.md`）。
- 各分类的编写要求与模板见对应目录 README：
  - 需求：[requirements/README.md](requirements/README.md)
  - 设计：[design/README.md](design/README.md)
  - 开发：[development/README.md](development/README.md)
  - 测试：[testing/README.md](testing/README.md)
  - 部署：[deployment/README.md](deployment/README.md)
  - 决策记录模板：[decisions/README.md](decisions/README.md)
  - 功能规格：[design/specs/README.md](design/specs/README.md)
  - AI 规范：[ai/README.md](ai/README.md)

## 5. 目录与文件维护要求

- `docs/` 下所有由项目自行维护的目录（含嵌套子目录）都必须包含 `README.md`，说明目录用途、文件组织、已有文档用途与维护要求。
- 新增、删除、移动或重命名文档时，同步更新所有引用与索引，包括本 README、对应目录 README、[CHANGELOG.md](../CHANGELOG.md)，以及引用文档路径的配置（如 `locale/zh.json`、`locale/en.json` 的 `meta.detail`）。
- 文档内容必须基于代码、配置、脚本、实际运行结果或用户确认的信息，不得编造；无法确认的信息标记「待确认」。
- 明确区分已实现功能、开发中内容、规划内容与设计建议。
- 修改代码涉及功能、模块职责、接口/数据结构、配置项、构建或依赖时，检查相关文档是否需要同步更新。

## 6. 使用边界

本目录只存放文档，不存放实际运行程序、测试代码、脚本、配置或部署资源：

- 源码：`src/`
- 测试实现：`tests/`
- 构建脚本与产物：`build.mjs`、`lib/client.js`
- 插件元数据：`locale/`
- 协作模板：`.github/`、`.gitlab/`
