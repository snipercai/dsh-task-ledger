import type { TaskDerived } from '../types';

/** 每轮随消息发送给模型的台账快照上限（字符数）。 */
export const SNAPSHOT_MAX_CHARS = 24000;

/** 长文本字段截断长度。 */
const TEXT_MAX = 120;

/** 用户原文在提示词中的分隔标记；投影消息时只展示其后的内容。 */
export const USER_QUESTION_MARKER = '<<<USER_QUESTION>>>';

export interface LedgerSnapshot {
  json: string;
  total: number;
  included: number;
  truncated: boolean;
}

function clip(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  return text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX)}…` : text;
}

function toRow(record: TaskDerived): Record<string, unknown> {
  return {
    id: record.id,
    taskId: record.taskId,
    parentId: record.parentId,
    taskType: record.taskType,
    name: record.name,
    owner: record.owner,
    coOwner: record.coOwner,
    status: record.status,
    plannedDate: record.plannedDate,
    actualDate: record.actualDate,
    workload: record.workload,
    progress: clip(record.progress),
    riskNext: clip(record.riskNext),
    deliverable: clip(record.deliverable),
    taskTag: record.taskTag,
    lastUpdated: record.lastUpdated,
    isLeaf: record.isLeaf,
    isDelayed: record.isDelayed,
    delayDays: record.delayDays,
  };
}

/**
 * 生成紧凑台账快照：叶子任务优先、最近更新优先，超过字符上限时截断。
 */
export function buildLedgerSnapshot(records: readonly TaskDerived[]): LedgerSnapshot {
  const ordered = [...records].sort((a, b) => {
    if (a.isLeaf !== b.isLeaf) return a.isLeaf ? -1 : 1;
    const au = a.lastUpdated ?? '';
    const bu = b.lastUpdated ?? '';
    if (au !== bu) return bu.localeCompare(au);
    return a.id.localeCompare(b.id);
  });

  const rows: Array<Record<string, unknown>> = [];
  let size = 2; // []
  let truncated = false;
  for (const record of ordered) {
    const row = toRow(record);
    const cost = JSON.stringify(row).length + 2;
    if (size + cost > SNAPSHOT_MAX_CHARS) {
      truncated = true;
      break;
    }
    rows.push(row);
    size += cost;
  }

  return {
    json: JSON.stringify(rows),
    total: records.length,
    included: rows.length,
    truncated,
  };
}

/**
 * 组装发送给台账助手的提示词。指令为模型侧协议，不参与界面文案。
 */
export function buildChatPrompt(userText: string, snapshot: LedgerSnapshot, today: string): string {
  const truncatedNote = snapshot.truncated
    ? `\n注意：台账共 ${snapshot.total} 条，本次只提供 ${snapshot.included} 条，数据被截断；无法确认的任务请先反问，不要猜测。`
    : '';
  return [
    '你是「任务台账助手」。用简洁自然语言回答用户。',
    '需要修改台账时，在回答末尾追加一个 ```ledger-actions 代码块，内容为 JSON：',
    '{"version":1,"actions":[...]}',
    '可用动作：',
    '- {"op":"create","task":{name,owner,taskType,plannedDate,parentId?,coOwner?,status?,actualDate?,workload?,progress?,riskNext?,deliverable?,taskTag?}}',
    '- {"op":"update","target":{id|taskId|name},"patch":{字段:新值}}',
    '- {"op":"batchUpdate","targets":[{id|taskId|name}],"patch":{字段:新值}}',
    '- {"op":"delete","targets":[{id|taskId|name}]}',
    '规则：',
    '- 只输出一个动作块，单次最多 50 条动作；不要调用任何宿主工具，不要编造任务 ID。',
    '- 状态只能是 待启动 / 进行中 / 已完成 / 暂停 / 取消；日期格式 YYYY-MM-DD。',
    '- 标记为「已完成」时必须同时给出 actualDate 与 workload（小时）。',
    '- 删除父任务会递归删除后代，执行前会由用户确认。',
    `- 今天是 ${today}。`,
    truncatedNote,
    '',
    '台账数据（JSON 数组）：',
    snapshot.json,
    '',
    USER_QUESTION_MARKER,
    userText,
  ].join('\n');
}
