# 贡献指南

## 如何贡献

### 分支策略

采用 Trunk-based + Release 分支模型：

- `main`：主干分支，始终保持可发布状态
- `release/<issue-id>-<version>`：发布分支，从 main 拉出，发布后合并回 main 并打 tag
- `feat/<issue-id>-<description>`：功能分支，从 main 拉出
- `fix/<issue-id>-<description>`：修复分支，从 main 拉出
- `chore/<issue-id>-<description>`：杂项分支，从 main 拉出

规则：

- 分支命名格式为 `<type>/<issue-id>-<description>`，使用小写字母和连字符，如 `feat/12-column-freeze`、`fix/34-import-csv`
- 禁止直接向 main 提交代码，必须通过 Pull Request（PR）合并
- 功能分支生命周期尽量短，合并后立即删除
- 保持 main 始终可安装、可构建
- release 分支的修复必须同步回 main

#### Issue 与分支协作

每个分支对应一个 Issue，分支命名中包含 Issue 编号便于追踪。并行处理多个 Issue 时，建议每个 Issue 对应一个分支。

### 提交信息规范

遵循 [Conventional Commits](https://www.conventionalcommits.org/)：

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

允许的 type：

| type       | 说明                               |
| ---------- | ---------------------------------- |
| `feat`     | 新功能                             |
| `fix`      | Bug 修复                           |
| `docs`     | 文档变更                           |
| `style`    | 代码格式调整（不影响逻辑）         |
| `refactor` | 代码重构（不新增功能、不修复 Bug） |
| `perf`     | 性能优化                           |
| `test`     | 测试相关                           |
| `chore`    | 构建 / 工具 / 依赖变更             |
| `ci`       | CI 配置变更                        |
| `revert`   | 回退提交                           |

规则：

- description 使用祈使语气，如 `add column freeze` 而非 `added column freeze`
- scope 可选，用于说明影响范围，如 `feat(table): add column freeze`
- 破坏性变更在 type 后加 `!`，如 `feat(db)!: change task schema`

### Pull Request 流程

1. 从 main 创建功能分支
2. 开发完成后执行 `node build.mjs`，确认构建通过
3. 创建 PR，填写 PR 模板中的必填项
4. 至少一位团队成员审查通过后方可合并
5. 使用 Squash Merge 合并到 main，保持提交历史整洁
6. 合并后删除功能分支

PR 标题格式：`<type>(<scope>): <description>`（与提交信息规范一致）

## 代码审查

审查必检项：

- 代码逻辑正确性
- 是否引入安全风险（硬编码密钥、敏感数据泄露等）
- 是否符合项目代码风格与既有约定
- 是否对关键路径做了手工验证
- 是否有必要的文档更新

审查流程：

1. PR 创建后指定审查人
2. 审查人逐项检查必检项
3. 提出修改意见或批准
4. 作者根据意见修改并推送新提交
5. 审查人确认后批准合并

## 测试要求

当前仓库尚未接入自动化测试框架。提交 PR 前必须：

- 执行 `node build.mjs` 且无报错
- 在 DeepSeek Harness 中加载构建产物，手工验证受影响的功能路径
- Bug 修复需说明复现步骤与修复后的验证结果

后续引入测试框架时，需同步更新本文档并接入 CI。
