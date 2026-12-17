# 需求文档目录说明

## 1. 目录用途

本目录存放项目需求文档，描述项目需要实现什么、业务规则、使用方式与约束条件。需求文档回答：为什么需要该功能、目标用户与场景、系统具备哪些能力、有哪些规则和限制、如何判断需求满足。

## 2. 文档列表

| 文件 | 内容 |
| --- | --- |
| [functional-requirements.md](functional-requirements.md) | 功能与使用说明：任务台账、待办提醒、看板、对话助手、GitLab 多人同步、日志等全部功能的功能规则、操作方式、配置项、数据存储与已知限制 |

插件市场元数据 `locale/zh.json`、`locale/en.json` 的 `meta.detail` 指向本目录的 [functional-requirements.md](functional-requirements.md)，移动或重命名该文件时必须同步更新两份元数据。

## 3. 文件组织与命名

- 文件名使用小写英文与连字符，能识别需求主题，如 `functional-requirements.md`。
- 需求按业务模块或功能域拆分时，可在本目录内继续使用独立文件；新增文档同步更新本 README 与 [docs/README.md](../README.md)。
- 原始功能规格与迭代记录放在 [docs/design/specs/](../design/specs/README.md)，不重复复制到本目录。

## 4. 编写与维护要求

- 内容基于已确认需求、实际代码、配置和已验证行为，不得编造；代码推测出的行为不得直接写成已确认业务需求。
- 明确区分已实现功能、开发中内容、规划内容与设计建议；无法确认的信息标记「待确认」。
- 需求变更影响架构、接口、数据或测试时，检查 [docs/design/](../design/README.md)、[docs/decisions/](../decisions/README.md) 与 [docs/testing/](../testing/README.md) 是否需要同步更新。
- 本目录不存放详细技术实现方案、测试执行结果或部署操作步骤。
- 遵循 [docs/ai/documentation-standards.md](../ai/documentation-standards.md)。
