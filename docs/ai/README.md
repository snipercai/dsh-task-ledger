# AI 研发规范

## 1. 文档目的

本目录存放 AI 参与本项目研发时必须遵循的规范，是项目 AI 研发行为的权威依据。AI 在执行需求分析、方案设计、代码开发、测试、文档编写、缺陷修复和项目维护任务时，必须遵循相关规范。

本目录的规范依据团队《通用规范文档》并结合本项目实际情况裁剪；项目特有的技术约定（槽位、构建形态、i18n、Dexie 迁移、样式 token、同步安全等）记录在根目录 [CLAUDE.md](../../CLAUDE.md) 与 [docs/design/security.md](../design/security.md)，本目录不重复维护其正文。

## 2. 规范文件

| 文件 | 职责 | 适用场景 |
| --- | --- | --- |
| [principles.md](principles.md) | AI 研发基本原则和通用约束 | 所有研发任务 |
| [workflow.md](workflow.md) | AI 执行研发任务的工作流程 | 所有研发任务 |
| [coding-standards.md](coding-standards.md) | 代码理解、编写、修改和重构要求 | 涉及代码的任务 |
| [testing-standards.md](testing-standards.md) | 测试设计、执行和验证要求 | 涉及测试或代码变更的任务 |
| [documentation-standards.md](documentation-standards.md) | 项目文档的编写和维护要求 | 涉及文档的任务 |
| [security-standards.md](security-standards.md) | 安全要求和风险操作约束 | 所有涉及安全或敏感操作的任务 |
| [maintenance.md](maintenance.md) | 规范本身的维护、变更与一致性要求 | 规范维护任务 |

## 3. 阅读顺序

1. 阅读根目录 [AGENTS.md](../../AGENTS.md)。
2. 阅读本目录的 [principles.md](principles.md) 与 [workflow.md](workflow.md)。
3. 根据任务类型读取上表中的专项规范。
4. 阅读任务涉及的项目文档：项目技术约定见 [CLAUDE.md](../../CLAUDE.md)，文档索引见 [docs/README.md](../README.md)，架构见 [architecture.md](../design/architecture.md)，安全策略见 [security.md](../design/security.md)。
5. 检查相关代码和配置，确认文档描述与实际实现一致。

不得仅凭规范文件推断项目的实际实现情况。

## 4. 与其他入口的关系

- [AGENTS.md](../../AGENTS.md)：跨工具 AI 指令入口，指向本目录。
- [CLAUDE.md](../../CLAUDE.md)：Claude Code 专用入口，记录项目速览、关键约定与高风险区域；本项目被 AI 工具加载的上下文入口，不替代本目录规范。
- [docs/development/vibe-coding-guideline.md](../development/vibe-coding-guideline.md)：团队研发指南（工具配置、协作流程背景），与本目录规范冲突时，本目录与项目实际约定优先，并需在交付时说明冲突。

## 5. 规范适用原则

1. 所有 AI 研发任务都必须遵循 `principles.md` 和 `workflow.md`。
2. 根据任务内容读取并遵循其他相关规范，涉及多种研发活动时同时遵循对应规范。
3. 不得因为任务简单而违反安全、数据保护和用户授权要求。
4. 项目已有明确技术约定时，结合项目实际情况执行，不得机械套用与项目技术栈不兼容的通用建议。
5. 规范之间存在冲突时，暂停冲突部分的操作，说明冲突内容并请求用户确认。

## 6. 规范维护

规范的新增、修改与废弃遵循 [maintenance.md](maintenance.md)。新增规范前先检查现有规范是否已覆盖；每项规则只保留一个权威位置。

## 7. 术语约定

- **必须**：强制要求，不允许违反。
- **禁止**：明确不允许执行。
- **应**：默认要求；确有合理原因无法满足时，必须说明原因。
- **建议**：推荐做法，可根据项目实际情况调整。
- **可以**：允许采用的可选做法。
