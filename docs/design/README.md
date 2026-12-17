# 设计文档目录说明

## 1. 目录用途

本目录存放项目设计文档，描述系统架构、模块职责、组件关系、数据结构、接口、关键业务流程与安全设计，回答「系统如何设计、模块如何协作」。

## 2. 文档列表

| 文件 | 内容 |
| --- | --- |
| [architecture.md](architecture.md) | 系统架构：架构概览与架构图、模块划分与依赖、数据流、关键设计决策、外部依赖 |
| [security.md](security.md) | 安全设计：敏感信息管理、依赖安全、认证授权、数据安全、漏洞报告与 AI 编码安全红线 |
| [specs/](specs/README.md) | 功能规格与迭代实施记录（对话助手、对话区迭代、台账视图迭代） |

重大技术方案的决策过程与结论记录在 [docs/decisions/](../decisions/README.md)，`architecture.md` 中的「关键设计决策」为速查摘要，与决策记录冲突或需要扩展时以决策记录和实际代码为准。

## 3. 文件组织与命名

- 文件名使用小写英文与连字符，准确表达设计对象或主题。
- 架构或模块变化时更新 `architecture.md`；新增模块设计、数据模型、接口设计文档时放入本目录，并在本 README 登记。
- 规格文档放在 `specs/`，文件名保持现状，新增规格命名遵循小写英文与连字符。
- 本目录不存放原始需求、测试执行记录、部署操作手册或脚本代码；需求见 [docs/requirements/](../requirements/README.md)，测试见 [docs/testing/](../testing/README.md)。

## 4. 编写与维护要求

- 设计文档描述当前有效实现；尚未实现的方案必须明确标注为设计方案或计划。
- 架构、接口、数据结构或数据流变化时同步更新相关文档，并在 [CHANGELOG.md](../../CHANGELOG.md) 记录用户可见变化。
- 图表示例（如 Mermaid）与代码块应说明用途；文档间引用使用有效的相对路径。
- 遵循 [docs/ai/documentation-standards.md](../ai/documentation-standards.md)。
