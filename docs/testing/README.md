# 测试文档目录说明

## 1. 目录用途

本目录存放项目测试策略、测试范围、验证方式与测试记录等说明文档。实际测试代码与测试辅助资源放入根目录 `tests/`（见 [tests/README.md](../../tests/README.md)），AI 测试行为规范见 [docs/ai/testing-standards.md](../ai/testing-standards.md)。

## 2. 当前测试状态

- 仓库**尚未接入自动化测试框架**，`package.json` 未配置 `test` 脚本，`tests/` 目前只有目录说明，尚无实际测试代码。
- 当前验证方式：
  1. 代码改动后执行 `node build.mjs`，确认构建通过并产出 `lib/client.js`。
  2. 涉及界面/交互/同步/对话助手等变更时，在 DeepSeek Harness 中加载插件人工验证受影响路径。
  3. Bug 修复需说明复现步骤与修复后的验证结果（见 [CONTRIBUTING.md](../../CONTRIBUTING.md)）。
- 具体验证要求、边界场景与报告要求以 [docs/ai/testing-standards.md](../ai/testing-standards.md) 为准。

## 3. 文档列表与规划

当前目录暂无独立测试计划或测试报告文档。后续引入自动化测试或开展专项测试时，可按需补充：

- 测试策略/计划：覆盖范围、环境、数据准备、通过标准。
- 测试报告：记录对应代码版本或测试批次、实际执行结果、失败原因与未覆盖内容；只记录真实执行结果，不得编造。
- 测试数据与环境说明：不得包含真实敏感数据或真实 PAT。

新增文档放入本目录并在本 README 登记；文档文件名使用小写英文与连字符。

## 4. 维护要求

- 测试框架、执行命令或验证方式变化时，同步更新本 README、`tests/README.md`、[CONTRIBUTING.md](../../CONTRIBUTING.md)。
- 测试文档与 `tests/` 实际实现保持一致，不保留不存在的命令或文件清单。
- 遵循 [docs/ai/documentation-standards.md](../ai/documentation-standards.md)。
