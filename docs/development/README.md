# 开发文档目录说明

## 1. 目录用途

本目录存放开发相关文档，帮助开发人员理解研发流程、团队工具配置、开发环境与迭代记录。

环境要求、安装、构建命令与项目结构以根目录 [README.md](../../README.md) 与 [package.json](../../package.json)、[build.mjs](../../build.mjs) 为权威来源，本目录不重复维护；AI 研发规范见 [docs/ai/README.md](../ai/README.md)。

## 2. 文档列表

| 文件 | 内容 |
| --- | --- |
| [vibe-coding-guideline.md](vibe-coding-guideline.md) | 平台 SRE 团队 Vibe Coding 研发指南（v2.5）：AI 工具配置、项目工程配置、协作与 CI/CD 规范背景 |
| [dev-notes.md](dev-notes.md) | 开发与迭代笔记：关键变更的实现验证记录、待人工回归项与遗留事项（原根目录 `DevNotes.md`） |

## 3. 文件组织与命名

- 文件名使用小写英文与连字符；新增开发指南（如调试、排查、环境说明）放入本目录并在本 README 登记。
- `dev-notes.md` 只记录真实开发过程与验证限制，不替代 [CHANGELOG.md](../../CHANGELOG.md) 的版本变更记录，也不得编造历史记录。
- 本目录不存放实际脚本、测试代码、配置或 AI 专用规范；脚本与构建入口按现状保留在根目录或后续 `scripts/`，测试见 `tests/`，AI 规范见 `docs/ai/`。

## 4. 编写与维护要求

- 命令必须来自项目实际脚本、配置或已验证操作；未验证的命令明确标注。
- 涉及 DSH 宿主、GitLab 真实环境等未执行验证的内容，必须如实记录验证限制。
- 遵循 [docs/ai/documentation-standards.md](../ai/documentation-standards.md)。
