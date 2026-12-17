# 0004 GitLab 直连同步与字段级三向合并

- 状态：已采纳
- 记录日期：2026-12-17（原始决策日期待确认）
- 关联决策：[0002 浏览器本地存储与无后端架构](0002-browser-only-storage-and-no-backend.md)、[0005 同步范围按根任务类型与非破坏性历史操作](0005-sync-scope-and-non-destructive-history.md)

## 1. 背景与问题

多人需要共享同一份台账。项目无后端服务，用户已有内部 GitLab 仓库。需要确定如何同步共享 JSON、如何合并多端修改、如何避免并发覆盖以及如何处理受限内网网关。

## 2. 约束条件

- 浏览器直连 GitLab REST API，不经过中转服务。
- 网关不允许 `PRIVATE-TOKEN` 跨域头，统一使用 `Authorization: Bearer <PAT>` 且 `credentials: 'omit'`。
- 部分前置网关的 `OPTIONS` 预检不返回 `Access-Control-Allow-Origin`，需要可选的兼容模式。
- 单文件 JSON 存储下多用户并发提交可能互相覆盖。
- 插件数据.json 为明文，权限由仓库控制；PAT 以明文存 localStorage。

## 3. 考虑过的方案

- 依赖后端中转或自建同步服务：与无后端架构冲突，未采用。
- 浏览器直连 GitLab REST API + 三向合并 + 乐观锁：为当前采用方案。
- 兼容模式备选：当网关无法修复 CORS 预检时，改用 `private_token` 查询参数 + 表单编码的 Commits API，以简单请求规避 `OPTIONS` 预检；代价是令牌可能进入网关访问日志。

## 4. 最终决策

1. 配置存 localStorage `dsh-task-ledger:gitlab-sync`，状态存 `dsh-task-ledger:gitlab-sync-state`；三向合并基准存 Dexie `sync` 表（键 `base`，Dexie v4 新增）。
2. 同步流程：读取远端文件（Base64 解码）→ 解析 JSON → 按根任务类型计算范围 → 与本地范围做 `mergeTasks(baseScope, localScope, remoteScope)` 字段级三向合并 → 单事务写回本地范围内任务 → 提交远端。
3. 字段级合并规则：仅一端修改取修改端；两端同字段冲突默认取远端并在界面列出本地/远端值；修改 vs 删除冲突保留修改版本。
4. 提交内容 = 远端范围外任务原样保留 + 合并后范围内任务；使用文件 `last_commit_id` 乐观锁，并发冲突重读重试（最多 3 次）；启用兼容模式后改为表单编码 Commits API 并采用读后写重试。
5. 认证：普通模式 `Authorization: Bearer <PAT>`；兼容模式 `private_token` 查询参数；界面与日志中的令牌必须脱敏。
6. 自动同步由 `apply` 安装的定时器约每分钟检查一次，按配置频率（6h/24h/72h/7d 或仅手动）在 DSH 运行期间触发；首次同步远端与本地均有范围内数据时需用户选择初始化方式。

## 5. 决策依据

三向基准能区分「本地改」与「远端改」；文件级乐观锁与冲突列示降低多人并发写单文件的覆盖风险；兼容模式解决内网网关预检问题。实现见 [src/client/sync.ts](../../src/client/sync.ts)、[src/client/merge.ts](../../src/client/merge.ts) 与 [docs/design/architecture.md](../design/architecture.md)。

## 6. 影响与风险

- 开启兼容模式时令牌可能出现在 GitLab/网关访问日志与浏览器网络面板中，需按敏感信息管理。
- 同步冲突默认取远端，修改 vs 删除保留修改版本可能「复活」被删除任务；冲突会列出供用户确认。
- 共享 JSON 包含范围内任务完整字段，仓库权限需收敛。
- 自动同步仅在 DSH 运行期间生效，无法替代定时备份演练。

## 7. 相关文档

- [docs/design/architecture.md](../design/architecture.md)「GitLab 同步」
- [docs/design/security.md](../design/security.md)
- [docs/requirements/functional-requirements.md](../requirements/functional-requirements.md)「GitLab 多人同步」
- [CLAUDE.md](../../CLAUDE.md)「关键约定」15–16
