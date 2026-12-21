# dsh-cctask

DeepSeek Harness 客户端插件「任务台账」（npm 包名 `dsh-cctask`）：通过原生槽位注册左侧栏入口与主面板，提供 18 字段树形任务台账、待办提醒、看板与 GitLab 多人同步，数据存于浏览器 IndexedDB（Dexie）。

## 技术栈

- TypeScript + React 18，esbuild 打包为单 chunk
- DeepSeek Harness 插件体系（cordis 上下文、`ctx.slots`、`__ModuleLoader__`）
- Dexie 4（IndexedDB）、Zustand 5、TanStack Table/Virtual、ECharts 5、xlsx 0.18
- pnpm 管理依赖

## 环境要求

- DeepSeek Harness 宿主，`peerDependencies` 要求 `@deepseek-ai/dsh >= 0.2.2-rc.5`
- Node.js >= 18.0.0（`esbuild` 0.24.x 声明 `engines.node >= 18`；`build.mjs` 使用 ESM 与顶层 `await`）
- pnpm >= 10.26.0（`pnpm-lock.yaml` 为 `lockfileVersion 9.0`，且 `pnpm-workspace.yaml` 使用了 pnpm v10.26.0 引入的 `allowBuilds` 字段）

## 安装

任选一种方式安装：

1. **插件市场**：在 Harness 的 **Plugins → Discover** 中搜索 `dsh-cctask` 并点击安装（需已配置包含该包的索引源）。
2. **npm 命令行**：执行 `dsh plugin add dsh-cctask`；指定 profile 时执行 `dsh plugin --profile <profile-name> add dsh-cctask`。
3. **本地目录**：在仓库根目录执行 `dsh plugin add .`。
4. **离线 tarball**：执行 `node build.mjs && pnpm pack` 生成 `dsh-cctask-<version>.tgz`，再执行 `dsh plugin add ./dsh-cctask-<version>.tgz`。

安装完成后点击左侧栏「任务台账」入口即可使用。完整安装、卸载、升级与 npm 发布步骤见 [docs/deployment/deployment-guide.md](docs/deployment/deployment-guide.md)。

## 功能

- **任务台账**：18 列完整展示，树形结构（主键 `T-YYYYMMDD-NNN` + 展示层 `taskId`，如 `DS-01`），行内编辑（将状态改为「已完成」时弹框补填实际完成与工时，已有值作为默认值，确认后一并更新）、新增/子任务（子任务默认继承父任务类型）/编辑/物理删除（递归检查子树）、高级筛选面板（条件/条件组、且/或、按字段类型运算符、实时预览与 localStorage 持久化；命中 + 灰显祖先路径）、类型排序（默认按类型顺序、同类型按任务ID升序，可调整并持久化）、计划完成列头排序（升序/降序/取消三态切换，同日期按类型顺序与任务ID）、列显隐/列宽偏好（localStorage 持久化，拖拽列宽只影响当前列并显示垂直提示线，横向滚动条常显且末尾预留可继续右滑的空白）、冻结列（「页面设置 → 列设置」中可配置冻结列数 0–6，默认 3，横向滚动时冻结最左侧可见列）、页面设置（工具栏弹窗整合列设置与类型排序，并提供字号 8–18px、行高 28–80px、页面缩放 20%–200%）、条件格式（延期/暂停/缺实际完成/超 14 天未更新/上级缺失，均引用 `--dsw-alias-*` token）；名称列仅根任务加粗、子任务按层级逐级缩进形成树状展示；状态为语义胶囊下拉框（单击即可展开选项，文字字号与字重同任务类型下拉），任务类型为下拉框，任务标签以小标签展示（文字随页面字号比例缩小，最多两行换行适配列宽）；可编辑字段常显描边控件（任务ID、任务名称、负责人、协办人保持纯文本点击编辑）；任务标签支持勾选一个或多个现有标签；父节点工时自动汇总为全部后代叶子工时之和并只读展示；「延期」「工时」两列居中显示，工时等数字输入框无加减步进按钮、仅手动输入，行内编辑框宽度随列宽自适应，「进展」「备注」「交付物」点击后弹出多行文本框浮层编辑以查看完整长文本（不改变行高），表格最后一列带与行边框同色的右边框；负责人/协办人输入框支持自定义常用人名标签快速填入。
- **待办提醒**：按「本周待完成 / 下周待完成 / 已延期未完成 / 本周已完成」四个分区聚合叶子任务（本周、下周按计划完成日期统计，延期任务优先去重，本周已完成按实际完成日期统计，并在任务数量后显示工时总计）；分区内默认按计划完成日期升序、同日期按任务类型顺序排列，各分区「计划完成」列头排序状态独立；列顺序与任务台账一致，列宽可拖拽并显示垂直提示线，横向滚动条常显且末尾预留空白；工具栏「页面设置」支持字号、行高、页面缩放、列显隐与冻结列数（0–6，默认 3）、类型排序；「延期」「工时」两列居中显示，工时等数字输入框仅手动输入，表格最后一列带与行边框同色的右边框；行内编辑方式与任务台账一致：任务类型与状态为常驻下拉框，任务ID、名称、负责人为纯文本点击编辑，任务标签为多选控件，其余可编辑字段为常显描边控件点击编辑（「进展」「备注」「交付物」点击后弹出多行文本框浮层编辑），提交时即时校验写库，状态改为「已完成」时弹出补充框填写实际完成与工时，名称列提供「＋」新增子任务与「✎」打开编辑抽屉。
- **顶部提醒栏**：常驻于 Tab 栏上方，所有 Tab 可见；第一行展示今日待办数量、本周待办数量与延期任务数量（与待办提醒页同口径：叶子任务、未完成状态，本周排除已延期任务），行最右侧显示当日日期（`YYYY年MM月DD日 星期W`）及本周周一至周日 7 天日历，当日高亮显示；第二行展示今日考勤打卡（上班 / 下班）、本周任务录入、本周站会周报（周报 / 站会）、下周重点梳理与下周议题收集共 7 个打卡按钮，点击在待办（黄）与已完成（绿）之间双向切换；状态仅存 localStorage（`dsh-task-ledger:reminder-checks`），按自然日与本周一自动重置。
- **看板**：仅统计叶子任务，9 张卡片 + 4 个 ECharts 图表。
- **对话助手**：主面板底部常驻可折叠对话区，复用 DSH 会话；支持语音输入、会话级模型选择、文件选择/拖拽上传与 `/` 技能联想；新建会话优先归属 `~/.dsh/task-ledger` 专用工作区「任务台账」（目录不可用时回退系统选择器或默认 cwd）；模型输出 `ledger-actions` 动作块，经用户确认后批量写入台账（新增、修改、批量改状态、递归删除）。
- **导入导出**：CSV/JSON/Excel 导入（两阶段，校验通过整批写入），CSV/JSON 导出（18 列全列，范围为快速搜索与高级筛选的最终命中集合）。
- **GitLab 多人同步**：把台账托管为 GitLab 仓库中的 JSON 文件，支持拉取/合并/提交、按频率自动同步、提交历史浏览与回滚、共享类型清理；按根任务的任务类型限定同步范围（选中类型的根任务整棵同步），范围外任务不推送也不删除。

## 技术要点

- 侧栏 `sidebar.panellist` 与主面板 `main` 均通过 `ctx.slots.inject()` 注册，`label` 为 thunk。
- 客户端为单 chunk `window.__ModuleLoader__.load({ id, factory })`，React/cordis 走基线外部模块。
- `locale` 用动态 `ctx.inject(['locale'], cb)`；组件内无中英文字面量，状态枚举存储始终为中文数据值、展示走 `t()`。
- 数据派生字段（`isLeaf`/`isDelayed`/`delayDays`，以及父节点 `workload` 汇总）运行时计算，不持久化。
- 高级筛选为纯函数求值（`filter.ts`），相对日期显式传入 `today`；筛选条件持久化到 localStorage，与台账数据分离。
- 对话助手通过 `ctx.sessions` 复用宿主模型能力；写操作以 `ledger-actions` 动作块表达，先校验、再人工确认、最后在单个 Dexie 事务中执行。台账上下文按「全量统计摘要 + 相关任务明细 + 会话增量」发送，避免大台账多轮对话时 token 线性增长。
- GitLab 同步直连仓库 REST API：认证使用 `Authorization: Bearer <PAT>`（网关不允许 `PRIVATE-TOKEN` 跨域头），以文件 `last_commit_id` 做乐观锁；同步基准（共同祖先）存 Dexie `sync` 表，拉取后与本地做字段级三向合并，冲突默认取远端并在界面列出。
- 同步范围以根任务的任务类型判定，选中类型的根任务及其全部后代整棵同步；范围外远端任务在提交时原样保留，范围外本地任务不参与同步。
- 「兼容模式（令牌走查询参数）」用于前置网关不支持 CORS 预检的环境：令牌改由 `private_token` 传递、写操作改用表单编码的 Commits API，只发简单请求、不触发 `OPTIONS`；代价是令牌会出现在网关访问日志中。
- 自动同步由插件 `apply` 安装的定时器执行，仅在 DSH 运行时生效。

## 项目结构

```text
.
├── index.js                # Host 半边入口
├── cordis.patch.yml        # 插件注入清单
├── build.mjs               # esbuild 构建脚本
├── src/client/             # 客户端源码（index.ts、views、chat、db、compute、sync 等）
│   ├── sync.ts             # GitLab 同步：配置、API、范围、调度、历史/回滚/清理
│   ├── merge.ts            # 三向合并与任务指纹
│   └── views/Sync*.tsx     # 同步 / 历史 / 清理界面
├── locale/                 # 插件市场展示元数据（zh/en）
├── lib/client.js           # 构建产物（随仓库提交）
├── docs/                   # 项目文档（索引见 docs/README.md）
│   ├── requirements/       # 功能与使用说明
│   ├── design/             # 架构、安全设计、specs 功能规格
│   ├── development/        # 开发与验证笔记
│   ├── testing/            # 测试说明（自动化测试尚未接入）
│   ├── deployment/         # 安装与 npm 发布指南
│   ├── decisions/          # 技术决策记录（ADR）
│   └── ai/                 # AI 研发规范
├── tests/                  # 自动化测试目录（当前仅目录说明）
├── AGENTS.md               # AI 指令入口（指向 docs/ai/ 权威规范）
├── CLAUDE.md               # Claude Code 上下文入口与项目关键约定
├── CONTRIBUTING.md         # 贡献流程、分支与提交规范
├── CHANGELOG.md            # 版本变更记录
├── .github/                # GitHub Issue / PR 模板
├── .gitlab/                # GitLab Issue / MR 模板
└── .trae/                  # 本地 AI 工具过程文档（已被 .gitignore 忽略，不入库）
```

目录职责与文档体系见 [docs/README.md](docs/README.md)。仓库当前未配置自动化测试、lint 与 typecheck 脚本，代码改动后至少执行构建并在 Harness 中人工验证受影响路径。

## 构建

```bash
pnpm install
node build.mjs   # 产出 lib/client.js
```

## 仓库镜像

主仓库为 GitHub。内部 GitLab 的 `main` 作为仓库镜像（已取消保护），每次合并后保持两个远端 `main` 一致：

```bash
git push gitlab main:main
```

注意：这与插件内的「GitLab 数据同步」是两件事；后者同步的是台账 JSON，不是源码。

## 相关文档

- [AI 指令入口](AGENTS.md)
- [项目上下文与关键约定](CLAUDE.md)
- [文档索引](docs/README.md)
- [AI 研发规范](docs/ai/README.md)
- [贡献指南](CONTRIBUTING.md)
- [系统架构](docs/design/architecture.md)
- [安全策略](docs/design/security.md)
- [功能说明](docs/requirements/functional-requirements.md)
- [技术决策记录](docs/decisions/README.md)
- [功能规格](docs/design/specs/README.md)
- [测试说明](docs/testing/README.md)
- [安装与 npm 发布指南](docs/deployment/deployment-guide.md)
- [变更记录](CHANGELOG.md)
