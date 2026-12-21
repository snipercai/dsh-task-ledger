# 系统架构

## 架构概览

`dsh-task-ledger` 是 DeepSeek Harness（DSH）的客户端插件。它不提供后端服务，而是通过 DSH 的槽位系统挂载到宿主界面，使用浏览器 IndexedDB 保存任务数据。

设计目标：

- **零后端**：任务数据默认只留在用户浏览器，插件停用或关闭页面不丢数据；仅底部对话助手会把全量统计摘要与相关任务明细随消息交给宿主配置的模型。启用 GitLab 同步后，范围内的任务会由浏览器直连用户配置的 GitLab 仓库读写。
- **跟随宿主主题与语言**：颜色全部走语义 token，文案走 locale 服务。
- **可独立分发**：`lib/client.js` 为单 chunk 产物，安装目录即可使用。

## 系统架构图

```mermaid
flowchart TB
  subgraph HOST["DeepSeek Harness 宿主"]
    HOSTHALF["index.js<br/>export function apply()"]
    LOADER["window.__ModuleLoader__"]
    SLOTS["槽位系统<br/>sidebar.panellist / main"]
    SESS["ctx.sessions<br/>宿主模型会话"]
    LOCALE["locale 服务（可选）"]
  end

  subgraph CLIENT["lib/client.js（单 chunk）"]
    ENTRY["src/client/index.ts"]
    ROOT["WorkbenchRoot"]
    REMINDERBAR["ReminderBar"]
    LEDGER["TaskLedgerView"]
    REMINDER["ReminderView"]
    DASH["DashboardView"]
    SYNC["SyncView / SyncHistory / SyncCleanup"]
    CHAT["LedgerChatPanel"]
    SYNCAPI["sync.ts / merge.ts"]
    IO["import.ts / export.ts"]
    COMPUTE["compute.ts / dashboard.ts"]
    FILTER["filter.ts / views/FilterPanel.tsx"]
    DB["db.ts（Dexie）"]
  end

  subgraph STORAGE["浏览器存储与第三方库"]
    IDB[("IndexedDB<br/>dsh-task-ledger（tasks + sync）")]
    LS[("localStorage<br/>同步配置 / 列偏好 / 筛选条件 / 自定义选项 / 提醒栏状态 / 日志")]
    ECH["ECharts"]
    XLSX["xlsx"]
  end

  subgraph EXTERNAL["外部服务（用户配置）"]
    GITLAB["GitLab 仓库<br/>共享 JSON 文件"]
  end

  HOSTHALF --> LOADER
  LOADER --> ENTRY
  ENTRY -->|ctx.slots.register| SLOTS
  ENTRY -.->|ctx.inject 动态获取| LOCALE
  SLOTS --> ROOT
  ROOT --> REMINDERBAR
  ROOT --> LEDGER
  ROOT --> REMINDER
  ROOT --> DASH
  ROOT --> SYNC
  ROOT --> CHAT
  SYNC --> SYNCAPI
  SYNCAPI --> DB
  SYNCAPI -.->|HTTPS + Bearer PAT| GITLAB
  SYNCAPI --> LS
  CHAT -.->|发送提示词 / 订阅事件| SESS
  LEDGER --> IO
  LEDGER --> COMPUTE
  LEDGER --> FILTER
  FILTER --> COMPUTE
  REMINDERBAR --> DB
  REMINDERBAR --> LS
  REMINDER --> DB
  LEDGER --> DB
  DASH --> COMPUTE
  CHAT --> COMPUTE
  CHAT --> DB
  COMPUTE --> DB
  DB --> IDB
  LEDGER --> LS
  DASH --> ECH
  IO --> XLSX
```

## 模块划分与依赖关系

| 模块 | 职责 | 依赖方向 |
| ---- | ---- | -------- |
| `index.js` | Host 半边入口，当前为空实现 | 无 |
| `cordis.patch.yml` | 声明插件注入 `task-ledger` | 宿主加载 |
| `src/client/index.ts` | 安装日志与 i18n，注册 `sidebar.panellist` 与 `main` 槽位 | → 视图、i18n、logger |
| `views/WorkbenchRoot.tsx` | 顶层容器：Tab 栏上方挂载顶部提醒栏，Tab 容器挂载台账 / 提醒 / 同步 / 看板四个视图、底部对话区与错误边界 | → ReminderBar、各视图、LedgerChatPanel |
| `views/ReminderBar.tsx` | 顶部提醒栏：统计今日 / 本周 / 延期数量，提供 5 组共 7 个打卡/提醒按钮；状态存 localStorage 并按天 / 周自动重置 | → db、compute、hooks、i18n |
| `views/TaskLedgerView.tsx` | 台账主表格：搜索快速过滤、任务类型排序、计划完成列头排序、高级筛选、行内编辑（状态改「已完成」时弹框补填实际完成与工时）、批量操作、页面设置（列显隐与冻结列、类型排序、字号、行高、页面缩放） | → db、compute、filter、options、import/export、store |
| `views/FilterPanel.tsx` | 高级筛选面板：条件/条件组编辑、且/或切换、同组拖动排序、实时匹配统计 | → filter |
| `views/ReminderView.tsx` | 待办提醒：本周 / 下周 / 已延期 / 本周已完成叶子任务聚合（默认按计划完成日期升序，各分区列头排序独立），页面设置（列显隐与冻结列、类型排序、字号、行高、页面缩放），行内编辑与新增子任务/编辑抽屉（复用台账的行内编辑组件与完成弹窗） | → db、compute、options、store |
| `views/EditableCell.tsx` | 行内编辑单元格（台账 / 待办提醒共用）：文本/数值/日期点击编辑，状态与任务类型常显下拉，长文本（进展/备注/交付物）点击弹出 body portal 多行文本框浮层 | 无 |
| `views/CompleteTaskDialog.tsx` | 完成状态补充弹窗（台账 / 待办提醒共用）：补填实际完成与工时 | → i18n |
| `views/useTaskInlineEdit.ts` | 行内编辑写库逻辑（台账 / 待办提醒共用）：单字段即时校验落库、完成弹窗状态与确认 | → db、compute、i18n |
| `views/PageSettingsModal.tsx` | 页面设置弹窗（台账 / 待办提醒共用）：显示设置、列显隐与冻结列数、类型排序 | → store、types、i18n |
| `views/DashboardView.tsx` | 看板：指标卡与 ECharts 图表 | → dashboard、compute |
| `views/LedgerChatPanel.tsx` | 底部对话区：会话复用、事件流投影、消息渲染、语音/模型/附件输入、确认弹窗 | → chat、db、compute |
| `views/TaskDetailDrawer.tsx` | 完整字段编辑抽屉（含标签与常用人名维护、父节点工时只读汇总） | → compute、options、db |
| `views/TagSelect.tsx` | 任务标签多选控件（台账 / 待办提醒共用，菜单通过 portal 挂载到 body） | → types、i18n |
| `views/ResizeGuide.tsx` | 列宽拖拽提示线（Hook + body portal 垂直参考线，台账 / 待办提醒共用） | 无 |
| `views/ImportDialog.tsx` | 导入向导：字段映射、预览、错误提示 | → import |
| `views/SyncView.tsx` | 同步主界面：连接配置、范围、频率、状态、结果与冲突列表 | → sync、merge、db |
| `views/SyncHistory.tsx` | 版本历史：提交列表、版本预览与下载、恢复确认 | → sync、export |
| `views/SyncCleanup.tsx` | 共享类型清单、勾选与两步高危确认清理 | → sync |
| `views/ErrorBoundary.tsx` | 渲染错误边界，避免整块白屏 | → logger |
| `views/LogViewer.tsx` | 日志在线查看：关键字过滤、增量刷新、导出日志文件 | → logger |
| `db.ts` | Dexie 表结构、版本迁移（v4 `sync` 基准表）、任务 ID 生成 | → types、compute |
| `sync.ts` | GitLab 同步：配置/状态、范围计算、REST 调用、三向合并调度、历史回滚、类型清理、自动同步定时器 | → db、merge、types、options、logger |
| `merge.ts` | 字段级三向合并、冲突模型、任务集合指纹（纯函数） | → types、import（FIELD_ORDER） |
| `compute.ts` | 日期工具、延期判定、叶子判定、派生（含父节点工时汇总）、校验、建议任务 ID | → types |
| `filter.ts` | 筛选模型、按字段类型运算符、纯函数求值、条件 localStorage 持久化 | → types、compute |
| `dashboard.ts` | 叶子任务统计与图表 option 构建 | → types |
| `chat/protocol.ts` | `ledger-actions` 动作块解析与结构校验 | → types |
| `chat/context.ts` | 全量摘要、相关任务选择、会话增量缓存与提示词组装 | → types、compute、dashboard |
| `chat/actions.ts` | 任务引用解析、校验计划、单事务执行 | → db、compute、types |
| `chat/model.ts` | 会话模型目录投影、分组与当前模型标签 | 宿主 `ctx.modelDirectories` |
| `chat/attachments.ts` | 附件队列、图片/文件分流上传、receipt 管理 | 宿主 `ctx.fileUpload` |
| `chat/voice.ts` | 语音就绪订阅、麦克风采集、重采样与 WAV 编码 | 宿主 `ctx.remote.speech` |
| `import.ts` | CSV 解析、字段映射、两阶段导入 | → types、compute |
| `export.ts` | CSV/JSON 序列化与浏览器下载 | → types |
| `types.ts` | 持久化类型、状态/类型/标签预置、18 列定义 | 无 |
| `options.ts` | 自定义任务类型/标签（含已删除标签标记）、常用人名、任务类型排序（localStorage） | → types |
| `store.ts` | Zustand：列宽 / 显隐 / 冻结列数 / 字号 / 行高 / 页面缩放偏好（localStorage） | 无 |
| `hooks.ts` | 实时查询与今日日期 Hook | → db、compute |
| `i18n.ts` + `locales/` | 中英文词典、`t` 绑定、中文兜底 | 宿主 locale 服务 |
| `logger.ts` | 环形缓冲日志、全局异常捕获、日志读取与导出 | 无 |
| `styles.ts` | 组件样式，全部引用 `--dsw-alias-*` | 无 |

依赖原则：视图只依赖数据与纯函数模块；`db.ts` 不依赖视图；`compute.ts`、`dashboard.ts`、`ai.ts` 为纯函数模块，不访问 DOM 与存储。

## 数据流

### 启动与渲染

1. 宿主加载 `cordis.patch.yml`，注入插件并调用 `index.js` 的 `apply()`。
2. 客户端 bundle 执行 `apply(ctx)`：安装日志器 → 注册词典 → 注册槽位。
3. 宿主将 `WorkbenchRoot` 渲染到 `main` 槽位，`PanelIcon` 渲染到侧栏。
4. `useLiveQuery` 订阅 `db.tasks`，数据变化自动触发重新渲染。
5. `deriveAll` 计算 `isLeaf` / `isDelayed` / `delayDays`，并将父节点 `workload` 替换为全部后代叶子工时之和，供各视图使用。

### 顶部提醒栏

1. `WorkbenchRoot` 在 Tab 栏上方常驻渲染 `ReminderBar`，所有 Tab 可见。
2. `ReminderBar` 通过 `useLiveQuery` 订阅 `db.tasks`，结合 `useToday()` 与 `deriveAll(records, today)` 计算今日 / 本周 / 延期任务数量；统计范围与待办提醒页一致（仅叶子任务、未完成状态，本周排除已延期任务）。
3. 打卡/提醒状态存 localStorage `dsh-task-ledger:reminder-checks`，记录 `date` 与周一日期 `weekStart`；日期或周切换时按旧键判定为过期并回到待办状态，不写 Dexie、不参与同步与导出。

### 筛选

1. `TaskLedgerView` 启动时从 localStorage 键 `dsh-task-ledger:filter` 读取根条件组，并监听条件变更实时写回。
2. `evaluateFilter(derived, filter, today)` 按组逻辑递归求值：未完成条件与空组忽略，无有效条件时返回 `null`（表示未启用高级筛选）；相对日期使用显式传入的 `today`。
3. 高级筛选命中集与搜索框的快速命中集取交集，得到最终 `hitSet`；表格渲染时再把祖先路径加入可见集并灰显。
4. 匹配统计、勾选可用性、批量操作与导出范围均基于最终 `hitSet`。

### 排序

1. `options.ts` 提供默认类型顺序（按类型名称）与用户自定义顺序（localStorage `dsh-task-ledger:task-type-order`，按类型编码保存）。
2. `orderTaskTypes` 依次按「用户保存顺序 → 默认名称顺序 → 其余选项」生成类型优先级；新任务类型自动补到末尾。
3. `TaskLedgerView` 把优先级映射为 `typeRank`，对根任务与各层子任务按「类型优先级 → taskId 自然升序」排序后交给 TanStack Table 渲染；在「页面设置 → 类型排序」中调整后立即重排并持久化。
4. 「计划完成」列头排序开启时，`TaskLedgerView` 优先按 `plannedDate`（空值始终置后）比较，再按类型优先级与 taskId；待办提醒的四个分区各自维护升序 / 降序 / 取消状态（初始升序），互不影响。

### 任务编辑

1. 行内编辑或详情抽屉产生字段变更。
2. `validateTask` 做字段校验（必填、枚举、任务 ID 格式、上级是否存在等）。
3. 校验通过后写入 Dexie；失败则展示错误，不落库。
4. Dexie 变更经 live query 回流到所有视图。

### 任务标签

1. `options.ts` 汇总预置标签、自定义标签与历史任务中出现过的标签，并排除 `dsh-task-ledger:deleted-task-tags` 中记录的已删除项。
2. 台账与待办提醒的标签单元格使用 `views/TagSelect.tsx` 多选控件，勾选结果以英文逗号拼接写回 `taskTag`。
3. 新增/编辑抽屉可新增标签，也可删除标签；删除时二次确认，在单个 Dexie 事务中移除所有任务上的该标签，并将标签写入已删除列表，避免预置或历史标签再次出现。

### 导入

两阶段设计，保证不会写入半批数据：

1. 阶段一：解析文件（CSV/JSON/Excel）→ 猜测字段映射 → 内存清洗 → 逐行校验 → 自动生成缺失任务 ID。
2. 阶段二：用户确认后在事务中 `bulkAdd`；任一行冲突则整批回滚。

### 导出

工具栏「导出」打开弹窗，选择 CSV 或 JSON 后以最终命中集合（快速搜索 ∩ 高级筛选）为范围，输出 18 列全列 CSV 或完整 JSON，通过 Blob 下载。

### 日志

工具栏「日志」打开在线日志查看弹窗：按关键字过滤（时间、级别、标签、正文、附加信息），每秒增量刷新，可导出 `.log` 文件；渲染崩溃时由错误边界直接导出。

### GitLab 同步

1. 配置存 localStorage `dsh-task-ledger:gitlab-sync`，状态存 `dsh-task-ledger:gitlab-sync-state`，三向合并基准存 Dexie `sync` 表（键 `base`）。
2. 手动「立即同步/仅拉取」或 `apply` 安装的 60 秒定时器触发；到期判定基于上次尝试时间与配置频率。
3. 浏览器直连 GitLab REST API：`GET` 文件（Base64 解码）→ 解析 JSON → 按根任务类型计算范围（命中类型的根任务整棵子树）。
4. `mergeTasks(baseScope, localScope, remoteScope)` 做字段级三向合并：仅一端修改取修改端，两端同字段冲突默认取远端并记录；修改 vs 删除保留修改版本。
5. 在单个 Dexie 事务中写回范围内任务（范围内删除 + `bulkPut`），范围外本地任务不动。
6. 组装提交内容 = 远端范围外任务（原样保留）+ 合并后范围内任务；`PUT` 携带读取时的 `last_commit_id` 乐观锁，并发冲突自动重试最多 3 次。
7. 成功后基准更新为合并结果；失败保留旧基准，本地合并结果作为未同步修改等待下次同步。
8. 历史回滚读取指定提交的 JSON，按当前范围只恢复范围内任务，并生成新的回滚提交；共享类型清理按根任务类型删除远端当前文件内容与本地对应根树，需两步确认。

### 看板

仅取叶子任务 → `buildStats` 汇总 → 生成 ECharts option → 渲染。

### 对话操作

1. 用户发送自然语言，客户端生成「全量统计摘要 + 相关任务明细」与协议提示词；同一会话首轮发送基础明细，后续只发送新增 / 变更 / 删除的增量，经 `ctx.sessions` 进入宿主会话。
2. 订阅会话事件流，将 `user/message` 与 `assistant/message` 投影到对话区；一轮结束后解析最后一个助手消息中的 `ledger-actions` 动作块。
3. 客户端解析任务引用、合并字段并逐条 `validateTask`，生成确认计划；重名或缺失的引用直接标记为阻塞。
4. 用户确认后在一个 Dexie 事务中执行；任一条失败整批回滚，live query 把结果刷新到各视图。

## 关键设计决策

重大决策的背景、约束与取舍记录在 [docs/decisions/](../decisions/README.md)（ADRs）；下表为速查摘要。

| 决策 | 原因 |
| ---- | ---- |
| 客户端单 chunk + 外部模块 | DSH 通过 `__ModuleLoader__` 加载插件；React/cordis 由宿主提供，避免双实例 |
| 状态枚举以中文持久化 | 历史数据兼容；展示层经 i18n 翻译，存储值不随语言变化 |
| 派生字段不落库 | 避免数据冗余与不一致；延期依赖显式传入的 `today`，便于测试和跨日刷新 |
| 筛选求值为纯函数 | 与 UI/存储解耦，便于复用与验证；相对日期显式传入 `today`，条件单独存 localStorage |
| Dexie 版本只增不改 | 保护用户本地数据，迁移可回放 |
| 看板只统计叶子任务 | 父任务为汇总节点，避免重复计数 |
| 导入两阶段 | 先校验后写入，整批事务保证一致性 |
| 颜色使用语义 token | 自动适配宿主深浅色主题，避免硬编码颜色 |
| 数据默认仅存浏览器 | 无后端依赖，降低部署与安全面；仅启用同步后由浏览器直连用户配置的 GitLab |
| 对话复用宿主会话 | 不引入模型密钥与外部请求；台账摘要与任务明细经宿主配置的模型处理 |
| 对话上下文分层 + 会话增量 | 全量摘要保证统计口径，相关明细保证点名任务可见，增量避免快照随轮次累积 |
| 对话写操作需人工确认 | 模型输出视为不可信输入，避免误改或误删本地数据 |
| 同步直连 GitLab，无中转 | 数据只发往用户配置的仓库，不用后端；三向基准存 Dexie，冲突默认取远端 |
| 范围按根任务类型整棵同步 | 保证子树完整，避免断链；范围外远端任务原样保留，避免误删他人数据 |
| 兼容模式（查询参数令牌 + 表单编码） | 前置网关缺少 CORS 预检头时仍可用；仅发简单请求，不触发 OPTIONS |
| 同步直连 GitLab REST API | 无后端可用，浏览器直连用户配置的仓库；网关 CORS 不允许 `PRIVATE-TOKEN`，统一用 `Authorization: Bearer` |
| 三向合并基准存 Dexie | 用上次同步结果作为共同祖先，才能区分「本地改」与「远端改」；基准与任务表分离，可单独清理 |
| 同步范围按根任务类型 | 树结构完整优先：选中类型的根任务整棵同步，避免出现断树；范围外远端保留、本地不动 |
| 提交使用 `last_commit_id` 乐观锁 | 多人并发写单文件时避免互相覆盖，冲突时重读重试而非强推 |
| 回滚/清理生成新提交 | 不改写 Git 历史，保留审计轨迹；配合两步确认降低误操作影响 |

## 外部依赖

| 依赖 | 用途 | 引入方式 |
| ---- | ---- | -------- |
| `@deepseek-ai/dsh` | 宿主与客户端运行时 | peer dependency，外部模块 |
| `ctx.sessions` | 对话助手复用宿主模型会话 | 宿主提供服务，不打包 |
| `ctx.modelDirectories` | 会话级模型选择，与 DSH 模型选择器共享状态 | 宿主提供服务，缺失时隐藏选择器 |
| `ctx.fileUpload` | 附件上传并获取 prompt receipt | 宿主提供服务，缺失时禁用附件 |
| `ctx.remote.speech` | 语音转写（实验性，需语音 Bundle） | 宿主提供服务，缺失时隐藏麦克风 |
| `ctx.remote.skills` | 当前会话可用 skill 列表 | 宿主提供服务，缺失时仅保留手动 `/name` |
| `ctx.uiWorkspace` / `ctx.workspaces` | 创建并复用 `~/.dsh/task-ledger` 专用工作区 | 首次新建会话时懒创建；native-only picker 下从现有会话 cwd 推导，必要时系统选择器指定；失败回退默认 cwd |
| `react` / `react-dom` | 视图渲染 | 宿主提供，外部模块 |
| `cordis` | 插件上下文 | 宿主提供，外部模块 |
| `dexie` | IndexedDB 封装 | 打包进 chunk |
| `@tanstack/react-table` / `@tanstack/react-virtual` | 表格与虚拟滚动 | 打包进 chunk |
| `zustand` | 列偏好状态 | 打包进 chunk |
| `echarts` | 看板图表 | 打包进 chunk |
| `xlsx` | Excel 导入解析 | 打包进 chunk |
| GitLab REST API | 读取/提交共享 JSON、历史与回滚 | 用户配置的仓库地址，HTTPS + PAT（兼容模式下令牌走查询参数） |
| GitLab REST API | 读写共享 JSON、列提交历史、按提交读取快照 | 用户配置的仓库地址；浏览器直连，HTTPS + `Authorization: Bearer <PAT>`，不打包 |
