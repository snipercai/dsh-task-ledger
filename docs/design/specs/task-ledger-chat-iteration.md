# 规格：任务台账助手对话区功能迭代（语音输入 / 模型选择 / 文件上传）

> 本文是 [task-ledger-chat.md](./task-ledger-chat.md) 的增量规格，只描述本次迭代；v1 的会话复用、动作协议、确认落库规则保持不变。

## 1. 背景与约束

台账底部对话区已复用 DSH 会话能力，但输入侧只有纯文本：

- 用户需要手动打字，移动端或长句场景效率低；
- 无法在台账助手内切换模型，只能去宿主会话里切换；
- 无法把 Excel、截图、说明文档等附件交给模型参考。

本次迭代参照 DSH 原生对话框的输入区设计，补齐三类能力：**语音输入、模型选择、文件上传**。

硬约束：

1. 台账助手仍复用 `ctx.sessions`，不直连模型服务，不新增后端。
2. 宿主 DSH 版本以 `>=0.2.2-rc.5` 为准。模型选择与文件上传由 web 基础 Bundle 默认提供；语音输入依赖实验性语音 Bundle，**可能不存在**，必须可降级。
3. 不修改已发布的 Dexie 版本；不新增第三方依赖；`lib/client.js` 仍为单 chunk。
4. 模型输出仍视为不可信输入，台账写操作仍必须经用户确认后在单个 Dexie 事务中执行。

## 2. 目标与非目标

### 目标

- 输入区提供附件按钮、模型选择器、麦克风按钮，布局与 DSH 原生输入区一致（左附件、右侧模型 / 语音 / 发送）。
- 语音识别结果只写入输入框草稿，不自动发送。
- 模型选择作用于当前台账助手会话，切换后下一轮生效；选择由宿主按会话持久化，刷新后保持。
- 附件随消息上传给宿主并进入模型上下文；上传失败不丢草稿与已选文件。
- 任一能力缺失时局部降级，不影响文本对话与台账其它功能。

### 非目标（本次不做）

- 不做语音自动发送、常开麦克风、唤醒词、流式字幕、语音合成。
- 不做把 Excel/CSV 附件自动解析并写入台账；附件只作为模型输入。
- 不做图片九宫格预览、拖拽排序、附件拖放；只做文件选择与移除。
- 不引入浏览器 `SpeechRecognition`/Web Speech API 作为第二条语音链路。
- 不改动 AI 分析 Tab、动作协议、确认弹窗与执行事务。

## 3. 决策与权衡

| 决策 | 采用方案 | 备选与理由 |
| --- | --- | --- |
| 语音来源 | 复用 DSH 实验性语音能力：`ctx.remote.speech` + 原生 `MediaRecorder` 采集，结果写回草稿 | 备选：浏览器 Web Speech API。它依赖 Chrome/Edge 在线识别、Firefox 不可用，且与 DSH 的本地 SenseVoice 模型能力重复，故不采用 |
| 语音可用性 | 仅当 `remote.speech` 存在且 Provider 就绪时显示麦克风；否则隐藏 | 备选：始终显示并提示去安装。会引入 DSH 插件详情页导航依赖，超出本次范围 |
| 文件用途 | 附件上传给模型，作为对话上下文 | 备选：附件解析后导入台账。会绕过两阶段导入校验，风险高且不属于对话功能 |
| 模型选择粒度 | 按会话选择，复用 `ctx.modelDirectories` 的共享状态 | 备选：每条消息临时指定。DSH 的模型选择本身就是会话级投影，自行维护会与宿主状态分叉 |

## 4. 用户流程

### 4.1 语音输入

1. 语音能力就绪时，输入区右侧显示麦克风按钮。
2. 点击后请求麦克风权限，进入录音态：麦克风变为停止按钮，显示录音时长或电平提示；发送按钮暂时禁用。
3. 点击停止：本地把录音解码并重采样为 16 kHz 单声道 PCM16 WAV，经 `remote.speech.transcribe` 转写。
4. 转写成功：文本插入当前输入框光标处（草稿变化时追加到末尾），聚焦输入框；不自动发送。
5. 取消、窗口失焦、页面隐藏、插件卸载：停止录音并释放音轨，不产生文本。

### 4.2 模型选择

1. 会话建立后，输入区右侧显示当前模型名。
2. 点击展开模型列表（按 Provider 分组），当前模型有选中态。
3. 选择后调用宿主选择接口；成功则标签立即更新，下一轮回复使用新模型。
4. 切换失败（如会话正在运行、writer 被占用）时保留原模型并提示原因。

### 4.3 文件上传

1. 点击附件按钮选择一个或多个文件，输入框上方出现文件 chip（名称、大小、移除按钮）。
2. 发送时先建立/复用会话，再逐个上传文件并显示进度。
3. 全部上传成功后发送消息：文件引用在前、台账提示词文本在后。
4. 任一文件上传失败：不发送消息，保留草稿与文件，失败 chip 可重试或移除。
5. 发送成功后清空输入框与附件；用户消息气泡展示附件名称。

## 5. UI 结构

```text
tl-chat
├─ tl-chat-head    [标题] [新建对话] [折叠/展开]
├─ tl-chat-body    消息列表（用户附件 chip + 文本 / 助手 / 系统）
└─ tl-chat-input   flex column
   ├─ tl-chat-files    [文件 chip × N]（可横向滚动）
   ├─ textarea
   └─ tl-chat-toolbar
      ├─ 附件按钮（＋ / 回形针）
      ├─ spacer
      ├─ 模型选择器（当前模型名 / 下拉）
      ├─ 麦克风按钮（可选）
      └─ 发送 / 停止按钮
```

状态：

- 录音中：麦克风按钮切换为停止；`chat.voice.recording` 提示；发送禁用。
- 转写中：按钮禁用并显示 `chat.voice.transcribing`；发送禁用。
- 上传中：发送按钮禁用并显示“上传中”；文件 chip 显示进度或“上传中…”。
- 上传失败：chip 标红，提供“重试 / 移除”。
- 模型加载失败：选择器显示 `chat.model.failed`，点击重试；不阻塞文本对话。
- 折叠时输入区整体隐藏，行为与 v1 一致。

## 6. 技术方案

### 6.1 服务注入与透传

`src/client/index.ts`：

- 基础依赖保持 `['slots', 'layout', 'sessions']`。
- 通过 `ctx.get()` 可选获取并透传：
  - `remote`（语音 Remote 命名空间宿主）
  - `fileUpload`（`FileUploadService`）
  - `modelDirectories`（`ModelDirectoryResolver`）
- `aiServices` 扩展为 `{ sessions, uiWorkspace, remote, fileUpload, modelDirectories }`。

`src/client/views/WorkbenchRoot.tsx`：继续透传给 `LedgerChatPanel`，不改变 Tab 结构。

`package.json` 的 `dsh.client.inject` 追加 `@deepseek-ai/dsh-client-file-upload` 与 `@deepseek-ai/dsh-client-ui-model-selection`，保证这两个服务先于本插件就绪；语音 Bundle 不加入硬依赖。

### 6.2 语音输入

新增 `src/client/chat/voice.ts`，只做三件事：

1. **就绪订阅**：若 `remote.speech` 存在，调用 `remote.speech.follow(signal)` 持续读取 `SpeechCatalog`；保存 `providers / selection / maxDurationSeconds / maxAudioBytes / connected`。卸载时 abort。
2. **录音与编码**：
   - `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })`。
   - `MediaRecorder` 收集数据，`AudioContext.decodeAudioData` 解码。
   - `OfflineAudioContext(1, min(duration, maxDurationSeconds) * 16000, 16000)` 重采样为单声道。
   - 编码 44 字节 PCM16 WAV 头 + 样本，`btoa` 转 base64。
   - 超过 `maxAudioBytes` 直接报错，不调用转写。
3. **转写调用**：`remote.speech.transcribe({ audioBase64, providerId, language }, signal)`，成功返回 `text`。

界面状态机：`idle → requesting → recording → transcribing → idle | error`。

- 录音开始时记录 `textarea.selectionStart/End`；转写成功时若输入值未变化，按记录位置插入，否则追加到末尾并补空格。
- `window blur`、`document visibilitychange`（隐藏）、组件卸载、Escape：取消录音并释放资源。
- Provider 未就绪（`preparation.phase` 不是 `ready / standby / waking`）时不显示麦克风；`remote.speech` 缺失时同样隐藏。
- 语音 Provider 的语言选择沿用宿主 `selection.language`，不在本插件内提供语言切换。

> 语音音频只在内存中停留到转写结束，不写入 IndexedDB，不写入台账。

### 6.3 模型选择

新增 `src/client/chat/model.ts`：

- `flatModelOptions(directoryState)`：把 `groups` 展平为 `{provider, model, label, groupLabel}`。
- `currentModelLabel(directoryState)`：匹配 `current` 得到展示名；无法匹配时返回 `chat.model.default`。
- `selectModel(directory, selection)`：调用 `directory.select(selection)`，失败时返回可本地化的错误 key。

`LedgerChatPanel`：

- 绑定会话后调用 `modelDirectories.directoryFor(sessionId)`（`sessionId` 取 `binding.session.sessionId`）。
- 首次打开选择器时 `directory.load()`；订阅 `directory.store` 刷新当前模型与列表。
- 选择器使用原生 `select`（按 Provider 用 `<optgroup>` 分组），样式走 `.tl-model-select`，避免自绘浮层。
- 会话运行中切换失败时展示 `chat.model.switchFailed` 与宿主错误信息；不强制 cancel。
- `modelDirectories` 缺失时不渲染选择器。

模型选择由 DSH 的 `session/modelSelection` 投影持久化，本插件不使用 localStorage 另存。

### 6.4 文件上传

新增 `src/client/chat/attachments.ts`：

```ts
interface PendingAttachment {
  id: string;
  file: File;
  status: 'pending' | 'uploading' | 'ready' | 'error';
  receiptId?: string;
  error?: string;
}
```

- 选择文件后仅保存在内存，状态 `pending`，不立即建会话。
- 发送流程：
  1. `ensureBinding()` 得到会话；
  2. 对每个 `pending` 文件调用 `fileUpload.upload(sessionId, file)`；
  3. 图片（`image/png|jpeg|webp|gif`）改用 `fileUpload.uploadImage(sessionId, file, file.type, file.name)`，其 receipt 会被宿主还原为图片；
  4. 全部成功得到 `receiptId`；
  5. 组装 `PromptContentPart[]`：`[{ type: 'file', receiptId }, ..., { type: 'text', text: prompt }]`，调用 `binding.session.prompt(parts, 'queue')`。
- 上传失败：该文件状态 `error`，中止本次发送；已成功的 receipt 保留在内存，重试时只上传失败项。
- 发送失败但上传成功：保留附件与草稿，可直接重发；若宿主提示 receipt 失效，则把该附件退回 `pending` 重新上传。
- 发送成功：清空附件列表与输入框。
- 附件数量与大小不设本地上限，由宿主校验并返回错误；本地只展示宿主错误信息。

消息投影扩展（`projectMessages`）：

- `user/message` 的 `content` 中 `type === 'file' | 'image'` 的项，用附件引用中的 `name` 生成 chip；无名称时显示 `chat.attachmentFallback`。
- 文本仍按 `<<<USER_QUESTION>>>` 截取，附件 chip 显示在文本之前。
- 助手消息与动作块解析逻辑不变。

### 6.5 会话生命周期

沿用 v1：

- 首次发送或首次发送带附件时懒创建会话；
- 会话 ID 存在 `localStorage: dsh-task-ledger:chat-session-id`；
- 「新建对话」释放引用并清理会话 ID，同时清空本地附件与语音状态；
- 组件卸载释放会话引用、语音订阅和录音资源。

## 7. 错误与降级

| 场景 | 行为 |
| --- | --- |
| `remote.speech` 缺失 | 不渲染麦克风；文本、模型、附件功能正常 |
| 语音 Provider 未准备/断连 | 麦克风隐藏；不弹安装引导（引导属于 DSH 语音 Bundle） |
| 麦克风权限拒绝 / 设备不存在 | 输入区提示 `chat.voice.permission` / `chat.voice.deviceMissing`，回到 idle |
| 录音为空或超限 | 提示 `chat.voice.empty` / `chat.voice.tooLarge`，不调用转写 |
| 转写失败 | 提示 `chat.voice.failed`，保留输入框原文 |
| `modelDirectories` 缺失 | 不渲染模型选择器 |
| 模型目录加载失败 | 选择器显示 `chat.model.failed`，可点击重试 |
| 模型切换被拒（运行中/writer 占用） | 保留原模型，提示 `chat.model.switchFailed` |
| `fileUpload` 缺失 | 附件按钮禁用，提示 `chat.attachUnavailable` |
| 文件上传失败 | 保留草稿与文件，chip 标红并可重试 |
| prompt 发送失败 | 保留草稿与上传结果，提示 `chat.sendFailed` |
| 会话不可用 | 与 v1 一致：输入区禁用并提示 `chat.unavailable` |

## 8. i18n、样式与兼容

新增词条至少包括：

- 附件：`chat.attach`、`chat.attachments`、`chat.removeAttachment`、`chat.uploading`、`chat.uploadFailed`、`chat.retryUpload`、`chat.attachUnavailable`、`chat.attachmentFallback`。
- 语音：`chat.voice.start`、`chat.voice.stop`、`chat.voice.recording`、`chat.voice.transcribing`、`chat.voice.failed`、`chat.voice.empty`、`chat.voice.tooLarge`、`chat.voice.permission`、`chat.voice.deviceMissing`。
- 模型：`chat.model.label`、`chat.model.default`、`chat.model.loading`、`chat.model.failed`、`chat.model.switchFailed`。

样式：

- 只使用 `--dsw-alias-*` 语义 token，禁止硬编码颜色。
- 新增 `.tl-chat-toolbar`、`.tl-chat-files`、`.tl-file-chip`、`.tl-model-select`、`.tl-voice-btn` 等类；窄宽度下工具栏可换行，文件 chip 横向滚动。
- 录音/转写状态用现有 `.tl-chat-badge` 或新增状态点，不改变对话区总高度逻辑。

兼容：

- 不修改 Dexie 版本与既有表结构。
- 不修改 `build.mjs` 的 external 列表；新增代码只使用已 external 的 React 与宿主服务。
- `lib/client.js` 仍为单 chunk。

## 9. 安全与隐私

- 语音音频仅存在于浏览器内存，转写结束或取消即释放；音频只发送给宿主配置的语音 Provider，不写入台账。
- 附件只通过宿主 `fileUpload` 暂存，不写入 IndexedDB，不读取用户未选择的路径。
- 台账快照、用户文本、附件会随消息发送给宿主模型；沿用 v1 的首次隐私提示。
- 模型选择只传递 Provider / model / reasoningEffort，不携带密钥；密钥仍由宿主管理。
- 附件名称只作为展示文本，不参与路径解析或命令执行。

## 10. 验收标准

1. 输入区左侧有附件按钮，右侧依次为模型选择、麦克风（可用时）、发送/停止。
2. 语音可用时：录音→停止→文本进入输入框，不自动发送；取消、失焦、切页不产生文本且释放麦克风。
3. 语音不可用时：麦克风不显示，文本对话、模型选择、附件上传均正常。
4. 模型选择器按 Provider 分组列出宿主可用模型；切换后标签更新，刷新页面后仍保持；运行中切换失败有提示且不崩溃。
5. 选择一个或多个附件后出现 chip；发送时逐个上传，成功后模型收到文件引用，用户气泡显示附件名。
6. 任一附件上传失败时不发送消息，草稿与文件保留，失败项可重试。
7. 上传成功但发送失败时，可直接重发，不重复上传已成功文件。
8. `fileUpload` / `modelDirectories` / `remote.speech` 任一缺失时局部降级，无白屏、无未捕获异常。
9. `node build.mjs` 构建通过，产物仍为单 chunk，React/cordis 仍为 external。
10. 中英文文案齐全，组件内无硬编码中文。

## 11. 实施任务拆分

| # | 任务 | 验证 |
| --- | --- | --- |
| 1 | `index.ts` 透传 `remote / fileUpload / modelDirectories`，更新 `package.json` client inject | 构建通过；服务缺失时插件仍能加载 |
| 2 | `chat/model.ts`：模型列表展平、当前模型标签、切换错误映射 | 用固定目录快照断言分组与标签 |
| 3 | `chat/attachments.ts`：附件队列、图片分流、上传与 receipt 管理 | 上传成功/失败/重试三条路径 |
| 4 | `chat/voice.ts`：就绪订阅、录音、重采样、WAV 编码、转写 | 手动验证录音、取消、权限拒绝、超限 |
| 5 | `LedgerChatPanel.tsx`：工具栏布局、模型选择器、语音按钮、附件 chip | 四种服务存在/缺失组合下渲染正确 |
| 6 | 发送流程接入附件与模型选择 | 多附件、图片、失败重试、发送失败 |
| 7 | `styles.ts` + 双语 locale | 深浅色主题、窄宽度换行、构建通过 |
| 8 | 消息投影展示附件 chip | 刷新后历史消息仍显示附件名 |

## 12. 风险与后续

- **实验性语音 API 变动**：`remote.speech` 属于实验命名空间，字段可能变化。所有访问集中在 `chat/voice.ts`，用可选链与运行时校验隔离；缺失即降级。
- **Web profile 无语音**：默认 web Bundle 不包含语音输入；只有启用 `@deepseek-ai/dsh-experimental-voice-input-bundle` 的环境才显示麦克风。需在 `docs/requirements/functional-requirements.md` 中说明。
- **附件 receipt 过期**：长时间停留后重发可能被宿主拒绝；按失败路径退回 `pending` 重新上传。
- **上下文体积**：台账上下文已改为「全量统计摘要 + 相关任务明细 + 会话增量」；附件仍会随消息进入模型上下文，后续可在附件过多时提示用户或限制单轮附件数。
- **模型切换与运行态**：运行中切换可能被宿主拒绝；本版不自动取消当前轮次。

## 13. 实施补充

- **语音作用域**：语音服务与 readiness 订阅统一放在 `ctx.inject(['remote.speech'])` 的作用域内，组件只消费 `get / getReadiness / transcribe` 桥接快照，避免 `remote.speech without inject`。
- **技能联想**：输入 `/` 时通过 `remote.skills.list` 拉取当前会话技能；发送时把 `/name` 放到提示词最前面，确保宿主识别并注入技能正文。
- **拖拽上传**：对话区接收文件拖拽，与点击选择共用附件队列与上传失败重试逻辑。
- **工作区归属**：新建会话优先归入 `~/.dsh/task-ledger` 专用工作区「任务台账」。桌面端目录选择器仅提供 native 能力时，`listDirectory` / `createDirectory` 不可用，改为从现有会话 cwd 推导路径；推导或注册失败时，在「新建对话」时回退系统文件夹选择器，最后才回退默认 cwd。
- **旧会话迁移**：DSH 不支持移动会话的 cwd，旧会话保持在“未分组”，新归属只对新建会话生效。
