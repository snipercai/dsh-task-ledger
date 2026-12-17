# .github 目录说明

## 1. 目录用途

本目录存放 GitHub 平台专用协作模板，用于规范 Issue 与 Pull Request 的信息填写。不存放项目通用研发规范或业务文档（这些位于 `docs/` 与根目录）。

## 2. 文件说明

| 路径 | 用途 |
| --- | --- |
| [pull_request_template.md](pull_request_template.md) | PR 模板：变更说明、关联 Issue、变更类型、测试说明、影响范围、风险与回滚、Checklist |
| [ISSUE_TEMPLATE/bug.md](ISSUE_TEMPLATE/bug.md) | 缺陷报告模板：问题描述、复现步骤、当前/期望结果、环境信息、附件与验收标准 |
| [ISSUE_TEMPLATE/feature.md](ISSUE_TEMPLATE/feature.md) | 功能需求模板：需求描述、背景、范围（包含/不包含）、验收标准、相关资料 |
| [ISSUE_TEMPLATE/default.md](ISSUE_TEMPLATE/default.md) | 通用工程任务模板：任务描述、背景、范围、验收标准、相关资料 |

## 3. 使用约定

- 本仓库主仓库位于 GitHub，内部 GitLab 的 `main` 作为仓库镜像（见 [README.md](../README.md)「仓库镜像」）；当前未配置 GitHub Actions 工作流。
- PR 模板中的检查项应与 [CONTRIBUTING.md](../CONTRIBUTING.md) 保持一致：至少执行 `node build.mjs`、说明验证情况、无敏感信息、涉及 Dexie 迁移时未修改旧版本块。
- GitLab 侧 Issue/MR 模板在 [`.gitlab/`](../.gitlab/README.md) 下单独维护，不复用本目录的 YAML Front Matter。
- 新增或调整模板时同步更新本 README。
