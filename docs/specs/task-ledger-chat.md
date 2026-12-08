# 规格：任务台账底部 DSH 对话助手

> 后续迭代：对话上下文已改为「全量统计摘要 + 相关任务明细 + 会话增量」；本规格中关于「全量快照 / 24000 字符上限」的描述仅代表 v1 行为。

## 1. 背景与约束

任务台账插件目前的主面板是「台账 / 周更新 / 看板 / AI 分析」四个 Tab，数据只存在浏览器 IndexedDB（Dexie），没有后端。

目标是在主面板下方增加一个常驻、可折叠的对话窗口，让用户用自然语言查询与修改任务。

三条硬约束决定了方案：

1. **DSH 没有「客户端工具」**：宿主的工具（`ctx.tools`）在 Host 进程执行，访问不到浏览器 IndexedDB。因此不能注册 `ledger_*` 工具让 Agent 直接调用。
2. **不能内嵌宿主会话组件**：DSH 的 Session / Conversation 槽位由 `ui-conversation`、`ui-chat` 等包声明并拥有，插件只能在已声明的槽位注册，不能在自己的面板里渲染别的插件的 React 组件。
3. **可行链路**：客户端已经注入了 `sessions` 服务，可以 `create()` → `retain()` → `session.prompt()`，并订阅 `binding.eventSource` 读取事件流。因此对话窗口自绘 UI、复用 DSH 的真实会话与模型能力；台账写操作由客户端解析模型输出后执行。

## 2. 目标与非目标

### 目标

- 在 `WorkbenchRoot` 的四个 Tab 下方提供常驻对话区，展开/收起状态持久化。
- 用户输入自然语言 → 复用/创建一个专用 DSH 会话 → 展示模型流式结果。
- 模型可输出结构化「台账动作」，客户端校验后**经用户确认**写入 Dexie，表格通过 liveQuery 自动刷新。
- 支持动作：新增任务、修改任务字段、批量改状态、删除任务（含后代递归）。
- 全量中文/英文文案走 `t()`；样式只用 `--dsw-alias-*` token。

### 非目标（本版不做）

- 不注册宿主工具，不改 Host 半边 `index.js`。
- 不把台账数据迁移到服务端，不新增网络依赖。
- 不做多轮工具调用循环（模型不能主动「再查一次」）；数据在每轮用户消息中随附。
- 不做消息 Markdown 富文本渲染（纯文本 + 换行即可，代码块动作块不展示原文）。
- 不做对话区高度拖拽，仅固定高度 + 折叠。
- 不改动现有 AI 分析 Tab 的行为。

## 3. 用户流程

1. 打开任务台账，底部显示对话区（默认展开，高度约 280px）。
2. 首次发送时懒创建会话「任务台账助手」，会话 ID 存入 `localStorage`；后续复用。
3. 用户输入，例如「把 T-20261203-001 标记为已完成，实际完成日期今天，工作量 6 小时」。
4. 客户端组装提示词：协议说明 + 当前台账快照 + 用户问题，调用 `session.prompt([{ type: 'text', text }], 'queue')`。
5. 模型回复。若回复包含 ` ```ledger-actions ` 代码块：
   - 客户端解析、校验、解析任务引用；
   - 弹出确认弹窗，逐条展示「操作类型 / 目标任务 / 字段变更」；
   - 用户点「确认执行」后在一个 Dexie 事务中执行；点「取消」不落库。
6. 执行成功后在对话区追加一条本地系统提示（不发送给模型），台账表格自动刷新。

## 4. UI 结构

```text
tl-root (flex column)
├─ tl-tabs
├─ view area (flex: 1, overflow: hidden)     ← 现有四个 Tab 内容
└─ tl-chat (border-top, 高 280px / 折叠 36px)
   ├─ tl-chat-head   [标题] [新建对话] [折叠/展开]
   ├─ tl-chat-body   消息列表（用户右 / 助手左 / 系统提示居中）
   └─ tl-chat-input  textarea + 发送/停止按钮
```

- 每个 Tab 切换不影响对话区（对话区位于 Tab 内容之外）。
- 折叠状态存 `localStorage: dsh-task-ledger:chat-collapsed`。
- 对话区内部包一层 `ErrorBoundary`，崩溃时只显示错误占位，不影响台账。
- `sessions` 不可用或创建会话失败时：输入区禁用，提示「当前宿主不支持会话能力」，并保留原有 AI 分析的复制方案作为兜底。

## 5. 技术方案

### 5.1 新增模块

| 模块 | 职责 |
| --- | --- |
| `src/client/chat/protocol.ts` | 动作块类型定义、解析、结构校验、任务引用解析、动作摘要文案数据 |
| `src/client/chat/actions.ts` | 在 Dexie 事务中执行动作；复用 `validateTask`、`nextTaskId`、`suggestTaskId`、`subtreeIds` |
| `src/client/chat/context.ts` | 生成台账快照（截断、上限）与提示词组装 |
| `src/client/views/LedgerChatPanel.tsx` | 会话生命周期、事件流投影为消息、输入/发送/停止、确认弹窗挂载 |

修改文件：

- `src/client/views/WorkbenchRoot.tsx`：在 Tab 内容下方挂载 `LedgerChatPanel`，透传 `t` 与 `aiServices.sessions`。
- `src/client/index.ts`：`aiServices` 已带 `sessions`，无需新增服务；如未传则补上。
- `src/client/styles.ts`：新增 `.tl-chat*` 与确认弹窗复用 `.tl-modal*`。
- `src/client/locales/zh.json`、`en.json`：新增 `chat.*` 词条。
- `src/client/types.ts`：如需要，导出动作补丁允许的字段集合（不新增持久化字段）。

不新增第三方依赖；不改 `db.ts` 版本；不改 `build.mjs`。

### 5.2 会话生命周期

```mermaid
sequenceDiagram
  participant U as 用户
  participant P as LedgerChatPanel
  participant S as ctx.sessions
  participant D as Dexie
  U->>P: 首次发送
  P->>S: create({})（无历史会话 ID 时）
  S-->>P: SessionId
  P->>P: localStorage 保存 sessionId
  P->>S: retain(id, { source: 'taskLedgerChat' })
  S-->>P: reference.ready → binding
  P->>D: 读取任务快照
  P->>binding.session: prompt([text], 'queue')
  binding.eventSource-->>P: 事件窗口变更
  P->>P: 投影消息 / 检测 turn/end
  P->>P: 解析最后一个 assistant/message 的动作块
  P->>U: 确认弹窗
  U->>P: 确认
  P->>D: 事务执行 → liveQuery 刷新表格
```

- `SessionReferenceSourceMap` 通过声明合并扩展一个 `taskLedgerChat: unknown` 标签（编译期类型安全，运行时是字符串）。
- 组件卸载时 `reference.release()`；不主动删除会话。
- 「新建对话」：release 当前引用、清空本地消息、移除 localStorage 中的会话 ID；下次发送再创建。
- 会话创建是**懒触发**的，仅打开面板不会生成侧栏会话。

### 5.3 事件流 → 消息投影

对 `binding.eventSource.getSnapshot().entries` 做纯函数投影：

- `event.type === 'user/message'` 且 `event.data.source?.kind === 'user'`：展示为用户消息；文本取 `content` 中的 `text` 块。发送时在提示词中加入 `<<<USER_QUESTION>>>` 分隔符，投影时只展示分隔符之后的用户原文。
- `event.type === 'assistant/message'`：展示为助手消息；只取 `text` 块，忽略 reasoning / tool call。
- 其他事件忽略（`turn/start`、`tool/call`、`assistant/attempt` 等）。
- `snapshot.running === true` 时在列表末尾显示「正在回复…」。
- 本版不解析 `assistant/live-chunk` 增量，只在 `turn/end` 后看到完整消息。

动作解析时机：当窗口出现新的 `turn/end` 且 `running === false` 时，取该轮最后一条 `assistant/message` 的文本解析动作块。

### 5.4 上下文负载

每次发送时从 `db.tasks.toArray()` 读取：

- `deriveAll(records, today)` 后按「叶子任务优先、最近更新优先」排序。
- 每条压缩为：`id / taskId / parentId / taskType / name / owner / status / plannedDate / actualDate / workload / progress / riskNext(截断 120 字) / taskTag / lastUpdated / isLeaf / isDelayed`。
- 总字符上限 24000；超限时追加 `truncated: true` 与总任务数，并在提示词中告知模型「数据被截断，无法确认的任务先反问」。
- 提示词结构：

```text
你是「任务台账助手」。只输出自然语言结论；需要修改台账时，在回答末尾追加一个 ```ledger-actions 代码块（JSON）。
禁止调用任何宿主工具，禁止编造任务 ID。
台账字段与取值：status ∈ 待启动|进行中|已完成|暂停|取消；日期 YYYY-MM-DD。
已完成任务必须同时给出 actualDate 与 workload。
今天是 {today}。
台账数据（JSON）：{...}
<<<USER_QUESTION>>>
{用户原文}
```

### 5.5 动作协议

````text
```ledger-actions
{
  "version": 1,
  "actions": [
    { "op": "create", "task": { "name": "...", "owner": "...", "taskType": "SP", "plannedDate": "2026-12-10", "parentId": null } },
    { "op": "update", "target": { "id": "T-20261203-001" }, "patch": { "status": "已完成", "actualDate": "2026-12-03", "workload": 6 } },
    { "op": "batchUpdate", "targets": [{ "taskId": "SP-02" }, { "id": "T-20261203-004" }], "patch": { "status": "暂停" } },
    { "op": "delete", "targets": [{ "name": "旧任务" }] }
  ]
}
```
````

- 任务引用按优先级解析：`id`（不可变主键）→ `taskId`（展示 ID）→ `name` 精确匹配；重名视为歧义，拒绝该动作。
- 单次最多 50 个动作；超限整批拒绝。
- 未知 `op`、未知字段、非法枚举一律整批拒绝，不执行任何一条。
- `create` 缺少 `plannedDate`、`owner`、`name`、`taskType` 时拒绝该动作并提示模型补充；`id`/`taskId` 由客户端生成（`nextTaskId` / `suggestTaskId`）。

### 5.6 执行规则

- 在 `db.transaction('rw', db.tasks, ...)` 中按顺序执行；任一条校验失败则整批回滚（与导入的两阶段、批量更新「整批校验未通过」的既有约定一致）。
- 每条动作执行前用 `validateTask` 校验最终记录（`create` 合并默认值后、`update` 合并 patch 后）。
- `update` 只允许 patch 白名单字段：`parentId / taskType / taskId / name / owner / coOwner / status / plannedDate / actualDate / workload / progress / riskNext / deliverable / taskTag / lastUpdated`；禁止改 `id`。
- `delete` 使用 `subtreeIds(id, records)` 展开后代，确认弹窗展示「将同时删除 N 个后代」。
- `batchUpdate` 逐条 `validateTask`，全部通过才写入。
- 成功/失败结果以本地系统消息显示，不自动再发一条 prompt 给模型（避免循环）。

### 5.7 确认弹窗

- 列出每条动作：类型徽标、目标任务（`taskId / name`）、字段变更 `旧值 → 新值`。
- 拒绝原因直接显示在对应行（例如「缺少工作量」「名称为『旧任务』的任务有 2 条」）。
- 按钮：取消 / 确认执行（存在阻塞原因时禁用）。
- 复用 `.tl-modal-overlay / .tl-modal*` 样式，不新增浮层层级约定。

## 6. 错误与降级

| 场景 | 行为 |
| --- | --- |
| `ctx.sessions` 缺失或注入失败 | 输入区禁用，展示 `chat.unavailable`；保留 AI 分析复制方案 |
| `create()` / `retain()` 失败 | 展示错误与重试按钮，不落库 |
| `prompt()` 返回失败 | 展示 `chat.sendFailed`，消息标红，保留用户输入 |
| 会话被删除/失效 | 清除 localStorage 会话 ID，下次发送重建 |
| 模型输出无动作块 | 只展示回复，不弹窗 |
| 动作块 JSON 非法 | 系统消息提示「无法解析操作指令」，不落库 |
| 校验失败 | 确认弹窗内标注原因；整批不执行 |
| 组件渲染异常 | `ErrorBoundary` 局部兜底，台账其余部分可用 |

## 7. i18n、样式与兼容

- 新增词条至少包括：`chat.title / chat.placeholder / chat.send / chat.stop / chat.newSession / chat.collapse / chat.expand / chat.empty / chat.thinking / chat.unavailable / chat.sendFailed / chat.parseFailed / chat.confirmTitle / chat.confirmApply / chat.applied / chat.rejected / chat.action.create / chat.action.update / chat.action.batchUpdate / chat.action.delete / chat.fieldsChanged / chat.descendants`。
- 状态与任务类型展示复用现有 `status.*`、`taskTypeLabel`，不新增枚举文案。
- 样式只用 `--dsw-alias-*`；消息气泡背景用 `bg-layer-1/2`，错误用 `state-error-primary`。
- 不修改已发布的 Dexie 版本；不改动对外 `exports`。

## 8. 安全与隐私

- 台账快照会随用户消息发送给当前配置的模型提供方；首次展开对话区时显示一次性提示（`chat.privacyHint`），可关闭。
- 模型输出视为不可信输入：解析用白名单与上限，禁止 `eval`、禁止动态导入、禁止执行任意代码。
- 删除、批量修改必须人工确认；确认弹窗展示影响范围（含后代）。
- 不引入新的网络请求、权限或存储位置。

## 9. 验收标准

1. 四个 Tab 下方均显示对话区；折叠状态刷新后保持。
2. 首次发送成功创建/复用会话，回复可见；会话 ID 跨刷新复用。
3. 助手返回动作块时弹确认窗；取消后 Dexie 无变化；确认后表格立即刷新。
4. 新增任务自动生成合法 `id` 与 `taskId`，并通过 `validateTask`。
5. 「已完成」任务缺少 `actualDate` 或 `workload` 时，确认窗标注原因且禁止执行。
6. 删除父任务时按后代数量提示，确认后整棵子树删除。
7. 非法 JSON / 未知 op / 超过 50 条时整批拒绝，界面有明确提示。
8. `sessions` 不可用时界面降级且不崩溃。
9. `node build.mjs` 构建通过，产物仍为单 chunk，React/cordis 仍为 external。
10. 中英文文案齐全，无组件内硬编码中文。

## 10. 实施任务拆分

| # | 任务 | 验证 |
| --- | --- | --- |
| 1 | `chat/protocol.ts`：类型、解析、校验、引用解析、摘要 | 用固定样例（合法/非法/超限/重名）跑通纯函数断言 |
| 2 | `chat/context.ts`：快照压缩、截断、提示词组装 | 构造 500 条任务，确认字符上限与截断标记 |
| 3 | `chat/actions.ts`：事务执行四类动作 | 校验失败整批回滚；删除含后代；新增 ID 合法 |
| 4 | `views/LedgerChatPanel.tsx`：会话创建/复用/释放、事件投影、输入发送 | 手动验证创建、复用、刷新恢复、停止 |
| 5 | 确认弹窗组件（可内联在 Panel 或独立文件） | 取消/确认/阻塞原因三种路径 |
| 6 | `WorkbenchRoot.tsx` 布局接入与折叠持久化 | 四个 Tab 切换、折叠刷新保持 |
| 7 | `styles.ts` + 双语 locale | 深浅色主题检查；构建通过 |
| 8 | 降级与错误处理 | 模拟 `sessions` 缺失、prompt 失败 |

## 11. 风险与后续

- **模型不遵循协议**：通过固定提示词 + 严格校验兜底；后续可考虑给会话绑定专用 agent preset（若宿主支持）。
- **上下文膨胀**：v1 每轮随附全量快照会累积在会话历史中。现已改为「全量统计摘要 + 相关任务明细 + 会话增量」，同一会话后续只发送变化任务；后续可继续评估「查询动作块」两阶段协议。
- **会话出现在侧栏**：专用助手会话是真实 DSH 会话，会进入侧栏列表；这是复用宿主能力的前提，需在文档中说明。
- **流式体验**：本版只显示最终消息；后续可解析 `assistant/live-chunk` 的增量文本。
