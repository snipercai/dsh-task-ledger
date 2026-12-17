# docs/design/specs 规格文档

## 1. 目录用途

本目录存放功能规格说明与迭代实施记录，描述功能背景、目标与非目标、用户流程、UI 结构、技术方案、错误降级、验收标准与实施拆分。

规格文档记录设计意图与当时的约定，**不保证其中全部内容已实现**；当前实际行为以源码、[docs/requirements/functional-requirements.md](../../requirements/functional-requirements.md) 与 [CHANGELOG.md](../../../CHANGELOG.md) 为准。

## 2. 文档列表

| 文件 | 内容 |
| --- | --- |
| [ledger-view-iteration.md](ledger-view-iteration.md) | 任务台账视图功能迭代规格：已确认口径、需求与验收、非目标等 |
| [task-ledger-chat.md](task-ledger-chat.md) | 任务台账底部 DSH 对话助手规格：流程、UI、技术方案、安全与验收标准 |
| [task-ledger-chat-iteration.md](task-ledger-chat-iteration.md) | 对话区功能迭代规格：语音输入、会话级模型选择、文件上传，以及实施补充 |

## 3. 编写与维护要求

- 新功能规格命名使用小写英文与连字符，文件名能识别功能主题；已有文件名保持不变。
- 规格文档应明确状态与边界：已实现的功能、后续实施项、非目标与待确认事项不得混淆。
- 重要技术决策的结论与理由记录在 [docs/decisions/](../../decisions/README.md)，规格文档可引用对应的 ADR 而不重复完整决策过程。
- 实现与规格发生偏差时，更新规格或补充实施记录，不得让文档与实现长期不一致。
- 本目录文档遵循 [docs/ai/documentation-standards.md](../../ai/documentation-standards.md)；不要将规格复制到其他文档重复维护，相关功能说明在 [docs/requirements/functional-requirements.md](../../requirements/functional-requirements.md) 中维护。
- 新增、删除文档后同步更新本 README 与 [docs/README.md](../../README.md)。
