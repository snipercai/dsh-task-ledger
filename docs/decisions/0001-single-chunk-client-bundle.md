# 0001 客户端单 chunk 构建与外部模块

- 状态：已采纳
- 记录日期：2026-12-17（原始决策日期待确认）
- 关联决策：无

## 1. 背景与问题

`dsh-cctask`（原包名 `dsh-task-ledger`）作为 DeepSeek Harness（DSH）客户端插件，由宿主通过 `window.__ModuleLoader__` 加载。需要确定客户端源码如何打包、哪些依赖由宿主提供、产物如何分发。

## 2. 约束条件

- DSH 插件通过 `cordis.patch.yml` 与模块加载器加载，入口必须符合宿主约定。
- 宿主已提供 `react`、`react-dom`、`cordis`、`@deepseek-ai/*` 等运行时；若插件重复打包会产生 React 双实例或与宿主上下文不兼容。
- 插件需要可独立分发：安装目录即可使用，`package.json` 的 `files` 包含 `lib/client.js`。

## 3. 考虑过的方案

现有项目资料未记录正式的多方案比较。从约束与现有实现看：

- 打包为包含 React/cordis 的完整产物或多 chunk 方案：会与宿主共享模块冲突，增加版本兼容风险，未采用。
- 由宿主提供共享模块、客户端打包为单 chunk：为当前实际采用方案。

## 4. 最终决策

- 使用 esbuild 将 `src/client/index.ts` 打包为单个 CJS 文件 `lib/client.js`。
- 产物以 `window.__ModuleLoader__.load({ id: 'dsh-cctask', factory: function (require) { ... } })` 包装，`id` 固定为当前包名 `dsh-cctask`（原为 `dsh-task-ledger`）。
- `react`、`react/*`、`react-dom`、`react-dom/*`、`cordis`、`cordis/*`、`@deepseek-ai/*` 设为 `external`，不打包进产物。
- `lib/client.js` 作为构建产物随仓库提交，`node build.mjs` 为唯一构建命令。

## 5. 决策依据

避免 React 双实例与宿主模块冲突，保证安装目录可直接分发使用；具体实现见 [build.mjs](../../build.mjs) 与 [docs/design/architecture.md](../design/architecture.md)。

## 6. 影响与风险

- 单 chunk 体积较大（当前包含 Dexie、TanStack、ECharts、xlsx 等），新增依赖需评估产物体积。
- 修改 `build.mjs` 的 external 列表或包装格式可能导致宿主白屏或 React 双实例，属于高风险区域。
- 仓库未配置自动化构建校验之外的类型/测试脚本，改动后至少执行 `node build.mjs`。

## 7. 相关文档

- [docs/design/architecture.md](../design/architecture.md)
- [CLAUDE.md](../../CLAUDE.md)「关键约定」「高风险区域」
- [README.md](../../README.md)
