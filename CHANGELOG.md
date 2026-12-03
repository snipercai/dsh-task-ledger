# Changelog

本项目变更记录遵循 [Keep a Changelog](https://keepachangelog.com/) 格式，版本号遵循 [Semantic Versioning](https://semver.org/)。

## [Unreleased]

## [0.1.0] - 2026-12-03

### Added

- 任务台账：18 字段树形表格，支持行内编辑、新增任务/子任务、完整编辑抽屉、批量更新状态与递归删除。
- 筛选：命中行高亮并灰显祖先路径；列显隐与列宽偏好持久化到 localStorage。
- 条件格式：延期、暂停、缺实际完成日期、超 14 天未更新、上级缺失。
- 周更新：仅展示应推进的叶子任务，批量编辑状态、实际完成、进展与最近更新。
- 看板：9 项指标卡片与 4 张 ECharts 图表，仅统计叶子任务。
- AI 分析：生成统计 JSON 与默认提示词，支持复制或发送到当前会话讨论。
- 导入导出：CSV/JSON/Excel 两阶段导入（先校验后整批写入），CSV/JSON 全列导出。
- 国际化：内置中英文词典，语言缺失时中文兜底。
- 数据存储：Dexie/IndexedDB 本地存储，支持历史数据版本迁移。
- 日志：内存环形缓冲 + localStorage 持久化，支持导出日志排查白屏。
