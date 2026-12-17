# 0002 浏览器本地存储与无后端架构

- 状态：已采纳
- 记录日期：2026-12-17（原始决策日期待确认）
- 关联决策：[0004 GitLab 直连同步与字段级三向合并](0004-gitlab-direct-sync-three-way-merge.md)

## 1. 背景与问题

任务台账插件需要保存 18 字段树形任务、用户偏好与配置，并支持多人协作同步。需要确定数据存储位置、是否需要自建后端服务以及部署形态。

## 2. 约束条件

- 插件以 DSH 客户端插件形态运行，定位为个人/团队轻量台账工具。
- 项目要求减少部署与安全面，不引入服务端依赖与后端运维。
- 对话助手复用宿主 DSH 会话能力，不自行持有模型密钥。
- 多人同步场景下用户已有内部 GitLab 仓库可托管数据。

## 3. 考虑过的方案

现有文档说明项目定位为「零后端」「无后端」，未记录正式的后端方案比较：

- 自建后端服务集中存储任务：需部署、鉴权与运维，项目未采用。
- 仅浏览器 IndexedDB 本地存储 + 用户可选配置 GitLab 仓库读写 JSON：为当前采用方案。

## 4. 最终决策

- 任务数据保存于浏览器 IndexedDB（Dexie，数据库名 `dsh-task-ledger`，包含 `tasks` 与 `sync` 表）；清除站点数据会导致本地数据丢失。
- 列宽/显隐/冻结列数、筛选条件、自定义标签与已删除标签、常用人名、同步配置与状态、日志等保存于 localStorage，键名统一以 `dsh-task-ledger:` 为前缀。
- 不提供后端服务；启用 GitLab 同步后，浏览器直连用户配置的 GitLab REST API 读写共享 JSON 文件（见 [0004](0004-gitlab-direct-sync-three-way-merge.md)）。
- 高级筛选、统计口径、派生字段等以客户端纯函数实现；数据导出由浏览器 Blob 下载生成 CSV/JSON。

## 5. 决策依据

数据默认留在浏览器可降低部署与安全面；同时通过本地导出与可选的 GitLab 同步满足备份与协作需求。详见 [docs/design/architecture.md](../design/architecture.md) 与 [README.md](../../README.md)。

## 6. 影响与风险

- 清除站点数据或更换浏览器 Profile 会丢失本地台账，需依赖导出或同步备份。
- 本地数据格式与索引结构迁移必须通过 Dexie 新增版本完成，禁止修改已发布 `version(N)` 块。
- localStorage 中保存有筛选条件人员姓名、同步配置（PAT 明文）等，需按 [docs/design/security.md](../design/security.md) 管理。
- 无服务端意味着权限控制依赖宿主会话与 GitLab 侧权限，插件不提升权限。

## 7. 相关文档

- [docs/design/architecture.md](../design/architecture.md)
- [docs/design/security.md](../design/security.md)
- [docs/requirements/functional-requirements.md](../requirements/functional-requirements.md)
- [CLAUDE.md](../../CLAUDE.md)「关键约定」
