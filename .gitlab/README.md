# .gitlab 目录说明

## 1. 目录用途

本目录存放 GitLab 平台专用协作模板，用于规范 Issue 与 Merge Request 的信息填写。不存放项目通用研发规范或业务文档（位于 `docs/` 与根目录）。

GitLab 与 GitHub 模板机制不同：GitLab 不使用 GitHub 模板的 YAML Front Matter；Issue 模板放在 `.gitlab/issue_templates/`，MR 模板放在 `.gitlab/merge_request_templates/`，文件名即模板名称。

## 2. 文件说明

| 路径 | 用途 |
| --- | --- |
| [issue_templates/Bug.md](issue_templates/Bug.md) | 缺陷反馈模板：问题描述、复现步骤、预期/实际结果、环境信息、日志或错误信息、补充信息 |
| [issue_templates/Feature Request.md](issue_templates/Feature%20Request.md) | 功能建议模板：需求背景、期望解决的问题、建议方案、预期效果、补充信息 |
| [issue_templates/Default.md](issue_templates/Default.md) | 通用工程任务模板：任务描述、背景、任务范围、验收标准、相关资料 |
| [merge_request_templates/Default.md](merge_request_templates/Default.md) | Merge Request 模板：变更说明、类型、关联事项、具体变更、验证情况、影响与风险、提交前检查 |

## 3. 使用约定

- 模板字段应与 [CONTRIBUTING.md](../CONTRIBUTING.md) 保持一致：MR 至少说明 `node build.mjs` 执行结果、DSH 内人工验证情况、是否涉及 Dexie 迁移（不得修改旧版本块）、是否提交敏感信息。
- 本仓库主仓库位于 GitHub，GitHub 模板见 [.github/README.md](../.github/README.md)；内部 GitLab 的 `main` 作为镜像仓库。若在 GitLab 侧启用协作流程，直接使用本目录模板。
- GitLab CI/CD 配置 `.gitlab-ci.yml` 放在仓库根目录，不放在本目录；当前仓库未配置 CI。
- 新增、删除或调整模板时同步更新本 README。
