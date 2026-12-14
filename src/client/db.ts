import Dexie, { type Table } from 'dexie';
import { yyyyMMdd } from './compute';
import { parseTaskType, TASK_TYPE_PRESETS, type TaskRecord } from './types';

/** GitLab 同步基准快照（三向合并的共同祖先）。 */
export interface SyncBaseRow {
  key: 'base';
  tasks: TaskRecord[];
  syncedAt: string;
}

/**
 * 任务台账数据库。已发布的 version(N) 块不可修改，只允许追加 version(N+1)。
 * v2：字段模型改版（删 KR/创建时间/更新时间，主标签→任务标签，展示ID→任务ID，
 *     新增任务类型，ID 改为 T-YYYYMMDD-三位序号，状态「未开始」→「待启动」）。
 * v4：新增 sync 表，保存 GitLab 同步基准快照。
 */
export class TaskLedgerDB extends Dexie {
  tasks!: Table<TaskRecord, string>;
  sync!: Table<SyncBaseRow, string>;

  constructor() {
    super('dsh-task-ledger');
    this.version(1).stores({
      tasks: 'id, parentId, status, kr, owner, mainTag, displayId',
    });
    this.version(2).stores({
      tasks: 'id, parentId, status, taskType, owner, taskTag, taskId',
    }).upgrade(async tx => {
      const table = tx.table('tasks');
      const all = (await table.toArray()) as unknown as Array<Record<string, any>>;
      if (!all.length) return;
      const date = yyyyMMdd(new Date());
      const typeByTag: Record<string, string> = { OKR: 'OKR任务(KR)', 专项: '专项任务(ZX)' };
      const defaultType = (r: Record<string, any>) => typeByTag[r.mainTag] ?? '专项任务(ZX)';

      // 1) 旧 id（T-{n}）→ 新 id（T-YYYYMMDD-NNN），保持原始顺序。
      const idMap = new Map<string, string>();
      all.forEach((r, i) => idMap.set(r.id, `T-${date}-${String(i + 1).padStart(3, '0')}`));

      // 2) 旧 displayId → 新 taskId（根：缩写-NN；子：父任务ID-NN），按层处理。
      const taskIdMap = new Map<string, string>();
      const rootSeq = new Map<string, number>();
      const childSeq = new Map<string, number>();
      const queue = all.slice();
      let guard = all.length * 2 + 1;
      while (queue.length && guard-- > 0) {
        let progressed = false;
        for (let i = 0; i < queue.length; i++) {
          const r = queue[i];
          if (!r.parentId || !idMap.has(r.parentId)) {
            const abbr = parseTaskType(defaultType(r))?.abbr ?? 'ZX';
            const n = (rootSeq.get(abbr) ?? 0) + 1;
            rootSeq.set(abbr, n);
            taskIdMap.set(r.id, `${abbr}-${String(n).padStart(2, '0')}`);
            queue.splice(i, 1);
            i--;
            progressed = true;
          } else if (taskIdMap.has(r.parentId)) {
            const prefix = taskIdMap.get(r.parentId)!;
            const n = (childSeq.get(r.parentId) ?? 0) + 1;
            childSeq.set(r.parentId, n);
            taskIdMap.set(r.id, `${prefix}-${String(n).padStart(2, '0')}`);
            queue.splice(i, 1);
            i--;
            progressed = true;
          }
        }
        if (!progressed) break; // 环引用
      }
      for (const r of queue) {
        const abbr = parseTaskType(defaultType(r))?.abbr ?? 'ZX';
        const n = (rootSeq.get(abbr) ?? 0) + 1;
        rootSeq.set(abbr, n);
        taskIdMap.set(r.id, `${abbr}-${String(n).padStart(2, '0')}`);
      }

      // 3) 重写记录。
      const migrated = all.map(r => {
        const n: Record<string, unknown> = { ...r };
        n.id = idMap.get(r.id);
        n.parentId = r.parentId && idMap.has(r.parentId) ? idMap.get(r.parentId) : null;
        n.taskId = taskIdMap.get(r.id) ?? (typeof r.displayId === 'string' ? r.displayId : n.id);
        n.taskType = typeof r.taskType === 'string' && r.taskType ? r.taskType : defaultType(r);
        n.taskTag = typeof r.taskTag === 'string' ? r.taskTag : (typeof r.mainTag === 'string' ? r.mainTag : '');
        if (r.status === '未开始') n.status = '待启动';
        if (n.workload == null) n.workload = null;
        if (n.lastUpdated == null) n.lastUpdated = null;
        delete n.displayId;
        delete n.mainTag;
        delete n.kr;
        delete n.createdAt;
        delete n.updatedAt;
        return n;
      });
      await table.clear();
      await table.bulkAdd(migrated as TaskRecord[]);
    });
    this.version(3).stores({
      tasks: 'id, parentId, status, taskType, owner, taskTag, taskId',
    }).upgrade(async tx => {
      const table = tx.table('tasks');
      const all = (await table.toArray()) as unknown as Array<Record<string, any>>;
      if (!all.length) return;
      const nameToCode = new Map<string, string>(TASK_TYPE_PRESETS.map(p => [p.name, p.code]));
      const migrated = all.map(r => {
        const raw = typeof r.taskType === 'string' ? r.taskType.trim() : '';
        let code = '';
        let name = raw;
        const m = /^\s*(.+?)\s*[(（]([A-Z]{1,4})[)）]\s*$/.exec(raw);
        if (m) name = m[1].trim();
        if (name === 'OKR任务') {
          code = 'SP';
        } else if (nameToCode.has(name)) {
          code = nameToCode.get(name)!;
        } else if (/^[A-Z]{1,4}$/.test(raw)) {
          code = raw;
        } else if (m) {
          code = m[2];
        } else {
          code = 'SP';
        }
        const tags = new Set<string>(
          (typeof r.taskTag === 'string' ? r.taskTag : '').split(/[,，;；、]/).map(s => s.trim()).filter(Boolean),
        );
        if (name === 'OKR任务') tags.add('OKR任务');
        return { ...r, taskType: code, taskTag: [...tags].join(',') };
      });
      await table.bulkPut(migrated as TaskRecord[]);
    });
    this.version(4).stores({
      sync: 'key',
    });
  }
}

export const db = new TaskLedgerDB();

/** 生成不可变主键 T-YYYYMMDD-三位序号（同日递增，全局唯一）。 */
export function nextTaskId(existingIds: ReadonlySet<string> | ReadonlyArray<string>, today?: string): string {
  const ids = Array.isArray(existingIds) ? existingIds : Array.from(existingIds);
  const date = today ? today.replace(/\D/g, '').slice(0, 8) : yyyyMMdd(new Date());
  const prefix = `T-${date}-`;
  let max = 0;
  for (const id of ids) {
    if (id.startsWith(prefix)) {
      const m = /^T-\d{8}-(\d+)$/.exec(id);
      if (m) max = Math.max(max, Number(m[1]));
    }
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}
