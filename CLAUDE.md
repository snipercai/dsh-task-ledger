# CLAUDE.md

本文件是 Claude Code 的项目上下文入口，只记录必须每次加载的项目信息与关键约定。AI 研发规范权威位置见 [AGENTS.md](AGENTS.md) 与 [docs/ai/README.md](docs/ai/README.md)；详细架构、功能与安全文档见 [docs/README.md](docs/README.md)。

## 项目速览

`dsh-cctask` 是 DeepSeek Harness（DSH）客户端插件「任务台账」：在左侧栏注册入口，在 `main` 槽位提供顶部提醒栏、18 字段树形任务台账（含高级筛选）、待办提醒、看板、GitLab 多人同步与底部对话助手（支持语音、会话级模型选择、附件拖拽上传与 `/` 技能联想）。数据存于浏览器 IndexedDB（Dexie），无后端服务；启用同步后按用户配置读写 GitLab 仓库中的 JSON。插件包名、组合包名与客户端模块 ID 为 `dsh-cctask`；浏览器本地存储键与 IndexedDB 数据库名仍沿用 `dsh-task-ledger` 前缀以兼容已有数据。

## 技术栈

- TypeScript + React 18（纯客户端），esbuild 打包为单 chunk
- DSH 插件体系：cordis 上下文、`ctx.slots.inject/register`、`window.__ModuleLoader__.load`
- Dexie 4（IndexedDB）、Zustand 5（列宽/显隐偏好，localStorage）
- TanStack Table / Virtual、ECharts 5、xlsx 0.18
- 对话助手复用宿主 DSH 会话（`ctx.sessions`），不直连模型服务
- GitLab 同步：浏览器直连 GitLab REST API，`Authorization: Bearer <PAT>`，无后端
- 包管理 pnpm；构建 `node build.mjs`

## 常用命令

```bash
pnpm install        # 安装依赖
node build.mjs      # 构建 lib/client.js（唯一产物）
```

仓库尚未配置 lint / test / typecheck 脚本。改动后至少执行构建，确认无编译错误。

## 项目结构

- `index.js`：Host 半边，导出空 `apply()`
- `cordis.patch.yml`：插件注入清单
- `src/client/`：客户端全部源码
  - `index.ts`：注册侧栏与主面板槽位
  - `views/`：顶部提醒栏（`ReminderBar`）/ 台账 / 待办提醒 / 看板 / GitLab 同步（`SyncView`/`SyncHistory`/`SyncCleanup`）/ 底部对话助手 / 详情抽屉 / 导入弹窗 / 筛选面板 / 日志查看（`LogViewer`）
  - `chat/`：动作协议解析、全量摘要与相关明细、会话增量、提示词、确认后的单事务执行
  - `db.ts`：Dexie 表结构与版本迁移（v4 新增 `sync` 基准表）
  - `sync.ts`：GitLab 同步配置/状态、范围计算、API、三向合并调度、历史回滚、共享类型清理
  - `merge.ts`：任务字段级三向合并、冲突模型与集合指纹
  - `compute.ts` / `dashboard.ts`：派生字段、统计
  - `filter.ts`：高级筛选模型、按字段类型运算符、纯函数求值与 localStorage 持久化
  - `import.ts` / `export.ts`：CSV/JSON/Excel 两阶段导入与导出
  - `i18n.ts` + `locales/`：中英文词典
- `locale/`：插件市场展示元数据（zh/en）
- `lib/client.js`：构建产物，随仓库提交
- `docs/`：架构、安全、功能说明等文档

## 关键约定

1. **槽位注册**：侧栏 `sidebar.panellist` 与主面板 `main` 均通过 `ctx.slots.inject()` 注册，`label` 必须是 thunk。
2. **构建形态**：客户端必须是单 chunk，以 `window.__ModuleLoader__.load({ id, factory })` 包装；`react`、`react-dom`、`cordis`、`@deepseek-ai/*` 为外部模块，不得打包进产物。
3. **i18n**：组件内禁止写中英文字面量；状态枚举在存储中始终为中文数据值，展示统一走 `t()`；locale 服务缺失时中文兜底。
4. **数据派生**：`isLeaf` / `isDelayed` / `delayDays` 运行时计算，不持久化；父节点 `workload` 在派生层汇总为全部后代叶子工时之和，也不写库；延期判定必须显式传入 `today`，不在函数内部取当前时间；筛选中的相对日期同样显式传入 `today`。
5. **Dexie 迁移**：已发布的 `version(N)` 块不可修改，只允许追加 `version(N+1)`。
6. **统计口径**：看板只统计叶子任务；导出范围是最终筛选命中集合（快速搜索 ∩ 高级筛选）。
7. **样式**：只使用 `--dsw-alias-*` 语义 token，禁止硬编码十六进制颜色，保证深浅色主题自动切换。
8. **无后端**：不引入服务端依赖，所有数据默认留在浏览器；启用 GitLab 同步后按用户配置读写其仓库。
9. **对话写操作**：模型只输出 `ledger-actions` 动作块；必须经客户端解析、校验和用户确认后，在单个 Dexie 事务中执行，禁止自动落库。
10. **对话上下文**：每轮发送全量统计摘要 + 相关/变化任务明细，禁止再发送全量明细；按 `sessionId` 缓存已发送快照，同一会话后续只发增量，新建对话、会话失效或发送失败时清理缓存。
11. **排序**：台账树默认按「任务类型顺序 → 任务ID 自然升序」展示；类型顺序默认见 `options.ts` 的 `DEFAULT_TASK_TYPE_ORDER`，可通过工具栏「页面设置 → 类型排序」调整，按类型编码持久化到 localStorage，新类型追加到末尾。台账与待办提醒的「计划完成」列头有排序图标，点击在升序 / 降序 / 取消三态循环，启用时优先按 `plannedDate`（空值始终置后），相同再按类型顺序 → 任务ID；待办提醒四个分区各自独立维护排序状态（初始升序）。
12. **任务标签**：编辑为多选（`views/TagSelect.tsx`），持久化仍为英文逗号拼接的 `taskTag`；表格内标签文字字号按 `--tl-font-size` 的 0.82 比例缩小、高度同步缩小，并自动换行，最多显示 2 行（同时受行高限制）；标签目录与已删除标记存 localStorage（`dsh-task-ledger:custom-task-tags`、`dsh-task-ledger:deleted-task-tags`），删除标签必须在单个 Dexie 事务中移除所有任务上的该标签。
13. **常用人名**：负责人/协办人的候选姓名仅存 localStorage（`dsh-task-ledger:common-owners`），由用户在新增/编辑抽屉内增删；点击标签填入时负责人替换、协办人按英文逗号追加并去重，不自动收录历史姓名。
14. **同步范围**：以根任务的任务类型判定，选中类型的根任务及其全部后代整棵同步（子任务不可单独选择）；范围外远端任务在提交时原样保留，范围外本地任务不推送、不删除。
15. **同步认证与存储**：GitLab 请求必须用 `Authorization: Bearer <PAT>`（网关不允许 `PRIVATE-TOKEN`），`credentials: 'omit'`；PAT 明文存 localStorage（`dsh-task-ledger:gitlab-sync`），禁止写入日志/导出；提交使用文件 `last_commit_id` 乐观锁；开启兼容模式后改为 `private_token` 查询参数 + 表单编码的 Commits API（规避网关 CORS 预检），展示与日志中的令牌必须脱敏。
16. **同步合并**：三向基准存 Dexie `sync` 表（键 `base`）；字段级合并，冲突默认取远端并列在界面；修改 vs 删除冲突保留修改版本。仅写范围内任务，范围外本地任务不动。
17. **历史与清理**：回滚用旧快照生成新提交（不 force push），只恢复范围内任务；共享类型清理需两步确认，同时删除远端当前文件与本地对应根树，但 Git 历史不会被改写。
18. **表格字段展示**：状态与任务类型为常驻下拉框（单击即展开，无需先进入编辑态）；状态用语义胶囊（`statusTone` 映射），任务类型用小标签样式，任务标签用小标签；可编辑字段常显描边控件，任务ID/任务名称/负责人/协办人为纯文本点击编辑；名称列仅根任务加粗，子任务按层级缩进 12px；「延期」「工时」两列表头与单元格内容居中；工时等数字输入框隐藏步进按钮仅手动输入；行内编辑态输入框 `box-sizing: border-box` 且可收缩，宽度随列宽自适应；进展、备注、交付物为长文本字段（`kind: 'longtext'`），点击后在单元格附近弹出挂载到 body 的多行文本框浮层（宽 320–480px、自动换行并随内容增高、超 240px 内部滚动，失焦或 `Ctrl/Cmd + Enter` 提交、`Esc` 取消、`Enter` 换行，表格滚动或窗口缩放时自动提交），不改变行高、不影响虚拟滚动。台账与待办提醒共用 `views/EditableCell.tsx`、`views/CompleteTaskDialog.tsx` 与 `views/useTaskInlineEdit.ts` 的行内编辑（单字段即时校验落库，状态改「已完成」弹框补填），待办提醒名称列同样提供「＋」新增子任务与「✎」编辑抽屉。
19. **顶部提醒栏**：`views/ReminderBar.tsx` 渲染在 `WorkbenchRoot` 的 Tab 栏上方，所有 Tab 可见；两行分别展示统计数量与 5 组共 7 个打卡/提醒按钮。统计口径与待办提醒页一致（仅叶子任务、状态为待启动/进行中/暂停；本周为周一至周日且排除已延期任务；延期沿用现有判定）。按钮点击在待办（警告黄）与已完成（成功绿）之间双向切换，状态仅存 localStorage `dsh-task-ledger:reminder-checks`，按日期键与本周一键在跨天/跨周时重置，不写 Dexie、不进同步与导出。
20. **列宽与冻结**：表格 `table-layout: fixed`，总宽度严格等于可见列宽之和，禁止再用 `min-width: 100%` 撑满（否则浏览器会按比例分摊富余宽度，拖拽一列会挤压其他列）；列宽/显隐/冻结列数统一存 localStorage `dsh-task-ledger:table-prefs`（台账 `frozenCount`、待办提醒 `reminderFrozenCount`，默认 3，范围 0–6）。冻结按「复选框列（台账常冻）+ 左侧前 N 个可见列」计算 `left` 偏移，仅对横向滚动生效；冻结只允许从左侧连续取前缀，不支持任意列冻结。台账与待办提醒的「页面设置」共用 `views/PageSettingsModal.tsx`，字号（`fontSize`，默认 12）、行高（`rowHeight`，默认 40）与页面缩放（`pageZoom`，默认 1）两个页面共用并同存该键；缩放用 CSS zoom 作用于内容区，弹窗/抽屉保持在缩放容器外。台账与待办提醒表格横向滚动条始终显示（自定义 `::-webkit-scrollbar`），内容右侧额外预留 240px 空白便于滚动后拖拽最后一列；拖拽列宽时通过 `views/ResizeGuide.tsx` 在 body portal 中显示垂直提示线；所有表头列均保留右边框，表格最后一列单元格右侧增加与行边框同色的右边框。

## 高风险区域

- `src/client/db.ts` 的 Dexie 迁移：改错会造成用户本地数据不可恢复。必须新增版本并编写升级逻辑，禁止修改旧版本块。
- `src/client/import.ts` 的两阶段导入：阶段一纯内存校验，阶段二事务写入。禁止绕过校验直接写库。
- `src/client/chat/actions.ts` 的动作执行：必须在整批校验通过后于单个 Dexie 事务中写入，禁止绕过用户确认或拆分事务。
- `src/client/index.ts` 的槽位注册与 `build.mjs` 的 external 列表：改错会导致宿主白屏或 React 双实例。
- `src/client/sync.ts`：会直接改写用户共享的 GitLab 文件并回写本地台账；回滚、清理为跨用户不可逆操作，禁止绕过两步确认或乐观锁。
- `src/client/db.ts` 的 `version(4)`：只新增 `sync` 表，不得改动 v1–v3 或覆盖 `tasks` 表结构。

## 规则引用

- AI 指令入口：`AGENTS.md`
- AI 研发规范（权威）：`docs/ai/README.md`
- 文档索引：`docs/README.md`
- 贡献流程、分支与提交规范：`CONTRIBUTING.md`
- 架构与模块依赖：`docs/design/architecture.md`
- 安全红线：`docs/design/security.md`
- 功能与使用说明：`docs/requirements/functional-requirements.md`
- 技术决策记录：`docs/decisions/README.md`
- 功能规格：`docs/design/specs/README.md`
- 测试说明：`docs/testing/README.md`、`tests/README.md`
