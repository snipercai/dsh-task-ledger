# AGENTS.md

本文件是 AI 进入本项目的指令入口，只提供必读指引与入口，不重复维护完整规范正文。

## 项目简介

`dsh-task-ledger` 是 DeepSeek Harness（DSH）客户端插件「任务台账」，TypeScript + React 18 纯客户端，esbuild 打包为单 chunk，数据默认存于浏览器 IndexedDB（Dexie），无后端服务。详见 [README.md](README.md)。

## 权威规范

开始任何研发任务前，必须按以下顺序阅读并遵循：

1. [docs/ai/README.md](docs/ai/README.md)：AI 研发规范总览与阅读顺序。
2. [docs/ai/principles.md](docs/ai/principles.md) 与 [docs/ai/workflow.md](docs/ai/workflow.md)：所有任务必读。
3. 按任务类型读取专项规范：
   - 代码修改：[docs/ai/coding-standards.md](docs/ai/coding-standards.md)
   - 测试与验证：[docs/ai/testing-standards.md](docs/ai/testing-standards.md)
   - 文档编写：[docs/ai/documentation-standards.md](docs/ai/documentation-standards.md)
   - 安全与授权：[docs/ai/security-standards.md](docs/ai/security-standards.md)
   - 规范维护：[docs/ai/maintenance.md](docs/ai/maintenance.md)

## 项目上下文与约定

- 项目速览、关键约定与高风险区域：[CLAUDE.md](CLAUDE.md)（Claude Code 专用入口，同时作为项目技术约定速查）。
- 项目文档索引：[docs/README.md](docs/README.md)。
- 架构与模块依赖：[docs/design/architecture.md](docs/design/architecture.md)。
- 安全策略：[docs/design/security.md](docs/design/security.md)。
- 功能与使用说明：[docs/requirements/functional-requirements.md](docs/requirements/functional-requirements.md)。
- 技术决策记录：[docs/decisions/README.md](docs/decisions/README.md)。
- 贡献、分支与提交规范：[CONTRIBUTING.md](CONTRIBUTING.md)。

## 常用命令与验证

```bash
pnpm install        # 安装依赖
node build.mjs      # 构建 lib/client.js（唯一产物）
```

仓库当前未配置 lint / test / typecheck 脚本。代码改动后至少执行 `node build.mjs` 确认无编译错误；功能变更还需在 DeepSeek Harness 中人工验证，未执行的验证必须如实说明。

## 特别约束

- 不得编造项目功能、测试结果、部署状态或历史记录；信息不足时标记「待确认」。
- 不得在文档、配置、日志或提交中写入真实密钥、令牌等敏感信息。
- 涉及删除、覆盖、大范围修改、Git 远程操作前，须先获得用户明确确认。
- 项目特有约束（槽位注册、单 chunk 构建、i18n、Dexie 只增不改、样式 token、对话确认落库、同步乐观锁等）以 [CLAUDE.md](CLAUDE.md) 的「关键约定」与「高风险区域」为准，不得违反。
