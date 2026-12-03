import React, { useMemo, useState } from 'react';
import { db } from '../db';
import { deriveAll, validateTask } from '../compute';
import { useLiveQuery, useToday } from '../hooks';
import { tr, type Translate } from '../i18n';
import { TASK_STATUSES, type TaskDerived, type TaskStatus } from '../types';

interface Props { t: Translate }

type DirtyPatch = Partial<Pick<TaskDerived, 'status' | 'actualDate' | 'progress' | 'lastUpdated'>>;

const IN_SCOPE: TaskStatus[] = ['进行中', '待启动', '暂停'];

export function WeeklyUpdateView(props: Props) {
  const { t } = props;
  const today = useToday();
  const records = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const derived = useMemo(() => deriveAll(records, today), [records, today]);
  const scope = useMemo(() => derived.filter(r => r.isLeaf && IN_SCOPE.includes(r.status)), [derived]);

  const [dirty, setDirty] = useState<Map<string, DirtyPatch>>(new Map());
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const setField = (id: string, field: keyof DirtyPatch, value: string) => {
    const parsed: unknown = field === 'actualDate' || field === 'lastUpdated' ? (value || null) : value;
    setDirty(prev => {
      const n = new Map(prev);
      const cur = n.get(id) ?? {};
      n.set(id, { ...cur, [field]: parsed });
      return n;
    });
  };

  const commit = async () => {
    const toWrite: Array<{ id: string; patch: DirtyPatch }> = [];
    const problems: string[] = [];
    for (const [id, patch] of dirty) {
      const latest = await db.tasks.get(id);
      if (!latest) continue;
      if (latest.status === '已完成' || latest.status === '取消') continue;
      const next = { ...latest, ...patch } as TaskDerived;
      const issues = validateTask(next, records, { forId: id });
      if (issues.length) problems.push(...issues.map(p => tr(p.messageKey, p.params)));
      else toWrite.push({ id, patch });
    }
    if (problems.length) {
      setNotice({ text: tr('validation.batchRejected') + ': ' + problems.join('; '), error: true });
      return;
    }
    let committed = 0;
    let skipped = 0;
    await db.transaction('rw', db.tasks, async () => {
      for (const { id, patch } of toWrite) {
        const latest = await db.tasks.get(id);
        if (!latest || latest.status === '已完成' || latest.status === '取消') { skipped++; continue; }
        await db.tasks.update(id, patch);
        committed++;
      }
    });
    setDirty(new Map());
    setNotice({ text: tr('weekly.committed', { count: String(committed) }) + (skipped ? ' · ' + tr('weekly.skipped', { count: String(skipped) }) : '') });
  };

  return React.createElement('div', { className: 'tl-root' },
    React.createElement('div', { className: 'tl-toolbar' },
      React.createElement('div', { className: 'tl-grow' }),
      React.createElement('span', { className: 'tl-hint' }, t('weekly.scope')),
      React.createElement('span', { className: 'tl-hint' }, dirty.size > 0 ? tr('weekly.dirty', { count: String(dirty.size) }) : ''),
      React.createElement('button', { className: 'tl-btn tl-btn--primary', disabled: dirty.size === 0, onClick: commit }, t('weekly.commit')),
    ),
    notice && React.createElement('div', { className: 'tl-notice', style: { margin: '8px 12px 0' }, onClick: () => setNotice(null) }, notice.text),
    React.createElement('div', { className: 'tl-table-wrap' },
      React.createElement('table', { className: 'tl-table', style: { width: '100%' } },
        React.createElement('thead', null,
          React.createElement('tr', null,
            ['name', 'owner', 'status', 'plannedDate', 'actualDate', 'progress', 'lastUpdated'].map(h =>
              React.createElement('th', { key: h, className: 'tl-th' }, t(`columns.${h}`))))),
        React.createElement('tbody', null,
          scope.map(r => {
            const d = dirty.get(r.id) ?? {};
            return React.createElement('tr', { key: r.id, className: 'tl-row', style: { height: 40 } },
              React.createElement('td', { className: 'tl-td', style: { minWidth: 260 } }, r.name),
              React.createElement('td', { className: 'tl-td', style: { minWidth: 120 } }, r.owner),
              React.createElement('td', { className: 'tl-td', style: { minWidth: 140 } },
                React.createElement('select', { className: 'tl-select', value: (d.status ?? r.status) as string, onChange: e => setField(r.id, 'status', e.target.value) },
                  TASK_STATUSES.map(s => React.createElement('option', { key: s, value: s }, t(`status.${s}`))))),
              React.createElement('td', { className: 'tl-td', style: { minWidth: 140 } }, r.plannedDate ?? ''),
              React.createElement('td', { className: 'tl-td', style: { minWidth: 140 } },
                React.createElement('input', { className: 'tl-input', type: 'date', value: String(d.actualDate ?? r.actualDate ?? ''), onChange: e => setField(r.id, 'actualDate', e.target.value) })),
              React.createElement('td', { className: 'tl-td', style: { minWidth: 200 } },
                React.createElement('input', { className: 'tl-input', value: String(d.progress ?? r.progress ?? ''), onChange: e => setField(r.id, 'progress', e.target.value) })),
              React.createElement('td', { className: 'tl-td', style: { minWidth: 140 } },
                React.createElement('input', { className: 'tl-input', type: 'date', value: String(d.lastUpdated ?? r.lastUpdated ?? ''), onChange: e => setField(r.id, 'lastUpdated', e.target.value) })),
            );
          }),
          scope.length === 0 && React.createElement('tr', null, React.createElement('td', { className: 'tl-empty', colSpan: 7 }, t('common.empty'))),
        ),
      ),
    ),
  );
}

