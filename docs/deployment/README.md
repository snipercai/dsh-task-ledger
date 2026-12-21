# 部署文档目录说明

## 1. 目录用途

本目录存放 `dsh-cctask` 的部署、安装、升级与发布说明，面向插件使用者与包维护者。

环境要求、构建命令与项目结构以根目录 [README.md](../../README.md) 与 [package.json](../../package.json)、[build.mjs](../../build.mjs) 为权威来源，本目录不重复维护；功能使用说明见 [docs/requirements/functional-requirements.md](../requirements/functional-requirements.md)。

## 2. 文档列表

| 文件 | 内容 |
| --- | --- |
| [deployment-guide.md](deployment-guide.md) | 插件安装步骤（插件市场 / npm / 本地目录 / tarball）、验证与卸载，以及发布 npm 包的完整步骤与注意事项 |

## 3. 文件组织与命名

- 文件名使用小写英文与连字符；新增部署、升级、回滚或运维文档放入本目录，并在本 README 与 [docs/README.md](../README.md) 登记。
- 文档中的命令与配置必须基于项目实际配置或明确标注未验证的内容；不得写入真实令牌、账号、密码或内网敏感地址。
- 遵循 [docs/ai/documentation-standards.md](../ai/documentation-standards.md)。
