# 安装与 npm 发布指南

## 1. 适用范围与前置条件

本指南面向两类读者：安装 `dsh-cctask` 插件的使用者，以及维护并发布该 npm 包的开发者。

- 插件包名：`dsh-cctask`
- 插件显示名：任务台账（英文 `Task Ledger`）
- 运行环境：DeepSeek Harness（DSH）宿主，`peerDependencies` 要求 `@deepseek-ai/dsh >= 0.2.2-rc.5`
- 源码构建环境：Node.js >= 18.0.0、pnpm >= 10.26.0
- 发布环境：可登录 npm 且对 `dsh-cctask` 包有发布权限的账号

> 更名说明：插件包名、组合包名与客户端模块 ID 已由 `dsh-task-ledger` 更名为 `dsh-cctask`，用于避免插件市场名称冲突。浏览器本地数据的 IndexedDB 数据库名（`dsh-task-ledger`）与 localStorage 键前缀（`dsh-task-ledger:*`）保持不变，已有任务与偏好设置不受影响。

## 2. 安装插件（使用者）

### 2.1 通过插件市场（Discover）

前提：插件市场索引已收录 `dsh-cctask`（索引条目的 `name` 为 `dsh-cctask`，`source.type` 为 `npm`）。DSH 默认不自带索引源，需先在插件页的实验性插件中开启「Custom plugin indexes」，并在 Discover 中添加可信索引地址。

1. 打开 DeepSeek Harness 的 **Plugins** 页面。
2. 进入 **Discover** 标签页，搜索 `dsh-cctask`。
3. 点击 **Install**，在确认弹窗中核对包名、版本与 npm 源后确认安装。
4. 安装完成后，在左侧栏点击「任务台账」图标打开面板。

### 2.2 通过 npm 包安装（命令行）

```sh
dsh plugin add dsh-cctask
```

指定 profile 时，将 `--profile` 放在 pnpm 参数之前：

```sh
dsh plugin --profile <profile-name> add dsh-cctask
```

安装指定版本：

```sh
dsh plugin add dsh-cctask@0.3.0
```

### 2.3 从本地源码目录安装（开发 / 联调）

1. 在插件仓库根目录安装依赖并构建：

```sh
pnpm install
node build.mjs
```

2. 安装本地目录：

```sh
dsh plugin add .
```

或指定 profile：

```sh
dsh plugin --profile <profile-name> add .
```

本地目录方式会链接整个目录，目录需保留 `node_modules` 与构建产物 `lib/client.js`。

### 2.4 通过 tarball 离线安装

1. 在仓库根目录构建并打包：

```sh
node build.mjs
pnpm pack
```

生成 `dsh-cctask-<version>.tgz`（当前版本 `0.4.1` 对应 `dsh-cctask-0.4.1.tgz`）。

2. 安装：

```sh
dsh plugin add ./dsh-cctask-0.4.1.tgz
```

### 2.5 验证安装与卸载

- 启动 DSH 后，左侧栏出现「任务台账」入口，点击可打开面板。
- 可选：安装后执行 `dsh --profile <profile-name> --dump-config`，配置树中应出现 `# == dsh-cctask` 层（该项未实际执行验证，以当前 DSH CLI 行为为准）。
- 卸载：`dsh plugin --profile <profile-name> remove dsh-cctask`。卸载插件不会删除浏览器中的任务数据。

## 3. 发布到 npm（维护者）

### 3.1 发布前检查

- `package.json` 中 `name` 为 `dsh-cctask`、`version` 符合 SemVer（当前 `0.4.1`），且未设置 `"private": true`。
- `files` 包含 `index.js`、`lib/client.js`、`cordis.patch.yml`、`locale/*.json`、`docs`、`icon.svg`；`README.md` 与 `package.json` 由 npm 自动包含。
- `peerDependencies` 声明 `@deepseek-ai/dsh` 版本范围；未声明 `engines.dsh` 时，DSH 按该 peer 范围检查兼容性。
- 已确认 npm 官方源上 `dsh-cctask` 包可发布且归属于当前维护者（可用 `npm view dsh-cctask version --registry=https://registry.npmjs.org/` 查看当前版本；首次发布前查询返回 404，名称可用）。

### 3.2 构建与本地校验

```sh
pnpm install
node build.mjs
npm pack --dry-run
```

确认：

- `lib/client.js` 首行模块 ID 为 `dsh-cctask`。
- `npm pack --dry-run` 列出的文件包含上述发布文件，且不包含 `node_modules` 或本地临时文件。

### 3.3 登录 npm

如果本机 npm 已配置内部镜像源，登录与发布时需显式指定官方源 `--registry=https://registry.npmjs.org/`：

```sh
npm login --registry=https://registry.npmjs.org/
```

或使用具有发布权限的 npm Token 配置 `~/.npmrc`（不要把令牌写入仓库或文档）。若使用 Token，可将其配置到官方源对应的认证项，或发布时通过 `--registry` 指定官方源。

> 不建议为发布永久修改全局 `registry`；使用命令行 `--registry` 参数即可，避免影响日常依赖安装所使用的镜像源。

### 3.4 发布

```sh
npm publish --registry=https://registry.npmjs.org/
```

- `dsh-cctask` 为非作用域公共包，默认公开发布。
- 发布前若修改了源码，必须先执行 `node build.mjs`，确保上传的 `lib/client.js` 为最新产物。
- 首次发布后可通过 `npm view dsh-cctask version --registry=https://registry.npmjs.org/` 确认版本；用户随后可执行 `dsh plugin add dsh-cctask` 安装。

### 3.5 后续版本发布

1. 更新 `package.json` 的 `version`（遵循 SemVer）与 [CHANGELOG.md](../../CHANGELOG.md)。
2. 执行 `node build.mjs` 重新构建并提交 `lib/client.js`。
3. 执行 `npm publish --registry=https://registry.npmjs.org/`。
4. 若维护插件市场索引，按新版本更新索引条目（版本号、`publishTimestamp`、`source` 等）。

### 3.6 撤回与回滚

- 优先发布新的修复版本；npm 对已发布版本的 unpublish 有时间与依赖限制，不作为常规回滚手段。
- 用户回退版本可执行 `dsh plugin add dsh-cctask@<旧版本>`。

## 4. 验证限制与注意事项

- 本指南编写时已执行 `node build.mjs`、`npm pack --dry-run` 与 `npm publish --registry=https://registry.npmjs.org/`（已发布 `dsh-cctask@0.4.0` 与 `0.4.1`）；尚未在 DSH 宿主中验证插件市场安装、命令行安装与卸载。
- 插件安装和运行要求 DSH 版本满足 `peerDependencies`（`>=0.2.2-rc.5`）；版本不兼容时 DSH 会拒绝或要求显式豁免。
- 请勿在文档、提交或日志中写入 npm Token、GitLab PAT 等敏感信息。

## 5. 相关文档

- [README.md](../../README.md)：项目总览、环境要求、构建与仓库镜像
- [CHANGELOG.md](../../CHANGELOG.md)：版本变更记录
- [docs/design/architecture.md](../design/architecture.md)：架构与模块依赖
- [docs/requirements/functional-requirements.md](../requirements/functional-requirements.md)：功能与使用说明
