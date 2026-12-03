import type { TaskDerived } from './types';
import { buildStats } from './dashboard';
import { tr } from './i18n';

/** 生成统计 JSON（含 workload 汇总），供会话讨论粘贴。 */
export function buildStatsJson(records: readonly TaskDerived[], today: string): Record<string, unknown> {
  const leafs = records.filter(r => r.isLeaf);
  const stats = buildStats(leafs);
  return {
    generatedAt: today,
    scope: 'leaf tasks only',
    totals: {
      total: stats.total,
      leaf: stats.leaf,
      doing: stats.doing,
      done: stats.done,
      delayed: stats.delayed,
      notStarted: stats.notStarted,
      paused: stats.paused,
      canceled: stats.canceled,
      workloadHours: stats.workload,
    },
    byStatus: stats.statusCounts,
    byTag: stats.tagCounts,
    byOwner: stats.ownerCounts,
    byDelay: stats.delayCounts,
  };
}

/** 默认提示词（专有名词不翻译；文案走 i18n）。 */
export function buildDefaultPrompt(): string {
  return tr('ai.promptDefault');
}
