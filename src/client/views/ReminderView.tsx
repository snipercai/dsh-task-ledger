import React, { useMemo, useState } from 'react';
import { db } from '../db';
import { deriveAll, parseDate, validateTask } from '../compute';
import { useLiveQuery, useToday } from '../hooks';
import { tr, type Translate } from '../i18n';
import { allTaskTags, allTaskTypes, getTaskTypeOrder, orderTaskTypes, saveTaskTypeOrder } from '../options';
import { useTablePrefs } from '../store';
import { statusTone, taskTypeCode, taskTypeLabel, TASK_STATUSES, type TaskDerived, type TaskStatus } from '../types';
import { PageSettingsModal } from './PageSettingsModal';
import { TagSelect } from './TagSelect';
import { ResizeGuide, useResizeGuide } from './ResizeGuide';

interface Props { t: Translate }

type DirtyPatch = Partial<Pick<TaskDerived, 'status' | 'plannedDate' | 'actualDate' | 'workload' | 'progress' | 'riskNext' | 'deliverable' | 'taskTag'>>;
type WritePatch = DirtyPatch & { lastUpdated: string };

const UNFINISHED: TaskStatus[] = ['进行中', '待启动', '暂停'];

/** 列顺序与任务台账 COLUMN_IDS 保持一致。 */
const COLUMNS = [
  'parentId', 'taskType', 'taskId', 'name', 'owner', 'status', 'plannedDate', 'actualDate',
  'delayDays', 'workload', 'progress', 'riskNext', 'deliverable', 'taskTag', 'lastUpdated',
] as const;

type ReminderColumnId = (typeof COLUMNS)[number];

const DEFAULT_WIDTHS: Record<ReminderColumnId, number> = {
  parentId: 160,
  taskType: 100,
  taskId: 100,
  name: 220,
  owner: 90,
  status: 110,
  plannedDate: 100,
  actualDate: 110,
  delayDays: 90,
  workload: 80,
  progress: 180,
  riskNext: 200,
  deliverable: 160,
  taskTag: 130,
  lastUpdated: 110,
};

/** 提醒页列宽 / 显隐偏好独立于台账，避免共用 key 相互覆盖。 */
const PREF_PREFIX = 'reminder.';

/** 单元格内可编辑控件铺满列宽，并随列宽调整。 */
const fieldStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box' };

/** 格式化为 YYYY-MM-DD。 */
function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 本周一（周一为一周第一天）。 */
function mondayOf(base: Date): Date {
  const offset = (base.getDay() + 6) % 7;
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
}

/** 在基准日期上偏移若干天。 */
function shiftDay(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

export function ReminderView(props: Props) {
  const { t } = props;
  const today = useToday();
  const records = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const derived = useMemo(() => deriveAll(records, today), [records, today]);

  // 与任务台账一致：任务类型顺序 → 任务ID 自然升序。
  const [typeOrder, setTypeOrder] = useState<string[]>(() => getTaskTypeOrder());
  const typeOptions = useMemo(() => orderTaskTypes(allTaskTypes(records), typeOrder), [records, typeOrder]);
  const moveType = (code: string, delta: number) => {
    const list = typeOptions.map(option => option.code);
    const at = list.indexOf(code);
    const to = at + delta;
    if (at < 0 || to < 0 || to >= list.length) return;
    [list[at], list[to]] = [list[to], list[at]];
    saveTaskTypeOrder(list);
    setTypeOrder(list);
  };
  const resetTypeOrder = () => {
    saveTaskTypeOrder([]);
    setTypeOrder([]);
  };
  const tagOptions = useMemo(() => allTaskTags(records), [records]);
  const typeRank = useMemo(() => {
    const rank = new Map<string, number>();
    typeOptions.forEach((option, index) => rank.set(option.code, index));
    return rank;
  }, [typeOptions]);
  // 计划完成排序：每个分区独立，初始升序（保持原有默认），点击切换升序 → 降序 → 取消；取消时按任务类型顺序 → 任务ID。
  type SortState = 'none' | 'asc' | 'desc';
  type SectionKey = 'thisWeek' | 'nextWeek' | 'delayed' | 'doneThisWeek';
  const [sectionSort, setSectionSort] = useState<Record<SectionKey, SortState>>({
    thisWeek: 'asc', nextWeek: 'asc', delayed: 'asc', doneThisWeek: 'asc',
  });
  const compareTasks = (sort: SortState) => (a: TaskDerived, b: TaskDerived) => {
    if (sort !== 'none') {
      const pa = a.plannedDate || '';
      const pb = b.plannedDate || '';
      if (pa !== pb) {
        if (!pa) return 1;
        if (!pb) return -1;
        const cmp = pa < pb ? -1 : 1;
        return sort === 'asc' ? cmp : -cmp;
      }
    }
    const ra = typeRank.get(taskTypeCode(a.taskType)) ?? Number.MAX_SAFE_INTEGER;
    const rb = typeRank.get(taskTypeCode(b.taskType)) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return (a.taskId || '').localeCompare(b.taskId || '', undefined, { numeric: true });
  };

  const { thisWeekRows, nextWeekRows, delayedRows, doneRows } = useMemo(() => {
    const empty = {
      thisWeekRows: [] as TaskDerived[], nextWeekRows: [] as TaskDerived[],
      delayedRows: [] as TaskDerived[], doneRows: [] as TaskDerived[],
    };
    const base = parseDate(today);
    if (!base) return empty;
    const monday = mondayOf(base);
    const thisStart = formatDate(monday);
    const thisEnd = formatDate(shiftDay(monday, 6));
    const nextMonday = shiftDay(monday, 7);
    const nextStart = formatDate(nextMonday);
    const nextEnd = formatDate(shiftDay(nextMonday, 6));
    const inRange = (value: string | null, start: string, end: string) =>
      !!value && value >= start && value <= end;
    const leaves = derived.filter(r => r.isLeaf);
    const unfinished = leaves.filter(r => UNFINISHED.includes(r.status));
    return {
      thisWeekRows: unfinished
        .filter(r => r.isDelayed !== '是' && inRange(r.plannedDate, thisStart, thisEnd))
        .sort(compareTasks(sectionSort.thisWeek)),
      nextWeekRows: unfinished
        .filter(r => r.isDelayed !== '是' && inRange(r.plannedDate, nextStart, nextEnd))
        .sort(compareTasks(sectionSort.nextWeek)),
      delayedRows: unfinished.filter(r => r.isDelayed === '是').sort(compareTasks(sectionSort.delayed)),
      doneRows: leaves
        .filter(r => r.status === '已完成' && inRange(r.actualDate, thisStart, thisEnd))
        .sort(compareTasks(sectionSort.doneThisWeek)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [derived, today, typeRank, sectionSort]);

  const byId = useMemo(() => new Map(records.map(r => [r.id, r])), [records]);
  const parentPath = (record: TaskDerived): string => {
    const names: string[] = [];
    let cur = record.parentId;
    let guard = 0;
    while (cur && guard < 20) {
      const p = byId.get(cur);
      if (!p) break;
      names.unshift(p.name);
      cur = p.parentId;
      guard++;
    }
    return names.join(' / ');
  };

  const columnSizing = useTablePrefs(s => s.columnSizing);
  const columnVisibility = useTablePrefs(s => s.columnVisibility);
  const setColumnSizing = useTablePrefs(s => s.setColumnSizing);
  const setColumnVisibility = useTablePrefs(s => s.setColumnVisibility);
  const frozenCount = useTablePrefs(s => s.reminderFrozenCount);
  const setFrozenCount = useTablePrefs(s => s.setReminderFrozenCount);
  const fontSize = useTablePrefs(s => s.fontSize);
  const rowHeight = useTablePrefs(s => s.rowHeight);
  const pageZoom = useTablePrefs(s => s.pageZoom);
  const [showPageSettings, setShowPageSettings] = useState(false);

  const widthOf = (id: ReminderColumnId): number => columnSizing[PREF_PREFIX + id] ?? DEFAULT_WIDTHS[id];
  const isVisible = (id: ReminderColumnId): boolean =>
    columnVisibility[PREF_PREFIX + id] ?? id !== 'lastUpdated';
  const visibleColumns = COLUMNS.filter(id => isVisible(id));
  // 横向滚动时冷冻用户配置的前 N 个可见列，其余列在冻结区下方滑动。
  const stickyLeft: Partial<Record<ReminderColumnId, number>> = {};
  let stickyOffset = 0;
  for (const id of visibleColumns.slice(0, frozenCount)) {
    stickyLeft[id] = stickyOffset;
    stickyOffset += widthOf(id);
  }
  const toggleColumn = (id: ReminderColumnId) => {
    const next = !isVisible(id);
    setColumnVisibility(prev => ({ ...prev, [PREF_PREFIX + id]: next }));
  };

  const onResizeStart = (id: ReminderColumnId, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    beginResizeGuide(e);
    const startX = e.clientX;
    const startWidth = widthOf(id);
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(60, startWidth + ev.clientX - startX);
      setColumnSizing(prev => ({ ...prev, [PREF_PREFIX + id]: next }));
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const [dirty, setDirty] = useState<Map<string, DirtyPatch>>(new Map());
  const { guide: resizeGuide, begin: beginResizeGuide } = useResizeGuide();
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const setField = <K extends keyof DirtyPatch>(id: string, field: K, value: DirtyPatch[K]) => {
    setDirty(prev => {
      const n = new Map(prev);
      const cur = n.get(id) ?? {};
      n.set(id, { ...cur, [field]: value } as DirtyPatch);
      return n;
    });
  };

  const commit = async () => {
    const toWrite: Array<{ id: string; patch: WritePatch }> = [];
    const problems: string[] = [];
    for (const [id, patch] of dirty) {
      const latest = await db.tasks.get(id);
      if (!latest) continue;
      if (latest.status === '取消') continue;
      const writePatch: WritePatch = { ...patch, lastUpdated: today };
      const next = { ...latest, ...writePatch } as TaskDerived;
      const issues = validateTask(next, records, { forId: id });
      if (issues.length) problems.push(...issues.map(p => tr(p.messageKey, p.params)));
      else toWrite.push({ id, patch: writePatch });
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
        if (!latest || latest.status === '取消') { skipped++; continue; }
        await db.tasks.update(id, patch);
        committed++;
      }
    });
    setDirty(new Map());
    setNotice({ text: tr('reminder.committed', { count: String(committed) }) + (skipped ? ' · ' + tr('reminder.skipped', { count: String(skipped) }) : '') });
  };

  const columnLabel = (id: ReminderColumnId): string =>
    id === 'parentId' ? t('reminder.parentTask') : t(`columns.${id}`);

  const renderCell = (r: TaskDerived, id: ReminderColumnId, d: DirtyPatch) => {
    switch (id) {
      case 'parentId': {
        const path = parentPath(r);
        return React.createElement('td', { className: 'tl-td', title: path }, path || '\u00A0');
      }
      case 'taskType': {
        const label = taskTypeLabel(r.taskType, typeOptions);
        return React.createElement('td', { className: 'tl-td' },
          label ? React.createElement('span', { className: 'tl-chip' }, label) : '');
      }
      case 'taskId':
        return React.createElement('td', { className: 'tl-td' }, r.taskId);
      case 'name':
        return React.createElement('td', { className: 'tl-td', title: r.name }, r.name);
      case 'owner':
        return React.createElement('td', { className: 'tl-td' }, r.owner);
      case 'status': {
        const status = ('status' in d ? d.status : r.status) as TaskStatus;
        return React.createElement('td', { className: 'tl-td' },
          React.createElement('select', {
            className: `tl-select tl-select--pill tl-tone--${statusTone(status)}`,
            style: fieldStyle, value: status,
            onChange: e => setField(r.id, 'status', e.target.value as TaskStatus),
          },
            TASK_STATUSES.map(s => React.createElement('option', { key: s, value: s }, t(`status.${s}`)))));
      }
      case 'plannedDate':
        return React.createElement('td', { className: 'tl-td' },
          React.createElement('input', { className: 'tl-input', style: fieldStyle, type: 'date', value: String(('plannedDate' in d ? d.plannedDate : r.plannedDate) ?? ''), onChange: e => setField(r.id, 'plannedDate', e.target.value || null) }));
      case 'actualDate':
        return React.createElement('td', { className: 'tl-td' },
          React.createElement('input', { className: 'tl-input', style: fieldStyle, type: 'date', value: String(('actualDate' in d ? d.actualDate : r.actualDate) ?? ''), onChange: e => setField(r.id, 'actualDate', e.target.value || null) }));
      case 'delayDays':
        return React.createElement('td', { className: 'tl-td tl-td--center' }, r.delayDays > 0 ? tr('delay.days', { days: r.delayDays }) : '');
      case 'workload':
        return React.createElement('td', { className: 'tl-td tl-td--center' },
          React.createElement('input', {
            className: 'tl-input', style: fieldStyle, type: 'number',
            value: String(('workload' in d ? d.workload : r.workload) ?? ''),
            onChange: e => setField(r.id, 'workload', e.target.value === '' ? null : Number(e.target.value)),
          }));
      case 'progress':
        return React.createElement('td', { className: 'tl-td' },
          React.createElement('input', { className: 'tl-input', style: fieldStyle, value: String(('progress' in d ? d.progress : r.progress) ?? ''), onChange: e => setField(r.id, 'progress', e.target.value) }));
      case 'riskNext':
        return React.createElement('td', { className: 'tl-td' },
          React.createElement('input', { className: 'tl-input', style: fieldStyle, value: String(('riskNext' in d ? d.riskNext : r.riskNext) ?? ''), onChange: e => setField(r.id, 'riskNext', e.target.value) }));
      case 'deliverable':
        return React.createElement('td', { className: 'tl-td' },
          React.createElement('input', { className: 'tl-input', style: fieldStyle, value: String(('deliverable' in d ? d.deliverable : r.deliverable) ?? ''), onChange: e => setField(r.id, 'deliverable', e.target.value) }));
      case 'taskTag':
        return React.createElement('td', { className: 'tl-td' },
          React.createElement(TagSelect, {
            value: String(('taskTag' in d ? d.taskTag : r.taskTag) ?? ''),
            options: tagOptions,
            onChange: next => setField(r.id, 'taskTag', next),
          }));
      case 'lastUpdated':
        return React.createElement('td', { className: 'tl-td' }, r.lastUpdated ?? '');
      default:
        return React.createElement('td', { className: 'tl-td' });
    }
  };

  const totalWidth = visibleColumns.reduce((sum, id) => sum + widthOf(id), 0);

  const renderSection = (titleKey: string, sectionKey: SectionKey, rows: TaskDerived[], variant?: 'delayed') => {
    const sort = sectionSort[sectionKey];
    const totalWorkload = rows.reduce((sum, r) => sum + (r.workload ?? 0), 0);
    return React.createElement('div', { className: 'tl-reminder-section', key: titleKey },
      React.createElement('h4', { className: 'tl-reminder-title' + (variant === 'delayed' ? ' tl-reminder-title--delayed' : '') },
        t(titleKey),
        React.createElement('span', { className: 'tl-reminder-count' }, tr('reminder.count', { count: String(rows.length) })),
        sectionKey === 'doneThisWeek' && React.createElement('span', { className: 'tl-reminder-count' },
          tr('reminder.workloadTotal', { hours: Math.round(totalWorkload * 100) / 100 }))),
      React.createElement('div', { className: 'tl-table-wrap tl-table-wrap--scroll-x' },
        React.createElement('div', { style: { width: totalWidth + 240, minWidth: '100%' } },
        React.createElement('table', { className: 'tl-table', style: { width: totalWidth } },
          React.createElement('colgroup', null,
            visibleColumns.map(id => React.createElement('col', { key: id, style: { width: widthOf(id) } }))),
          React.createElement('thead', null,
            React.createElement('tr', null,
              visibleColumns.map(id => React.createElement('th', {
                key: id,
                className: 'tl-th' + (stickyLeft[id] !== undefined ? ' tl-th--sticky' : ''),
                style: stickyLeft[id] !== undefined ? { left: stickyLeft[id] } : undefined,
              },
                React.createElement('div', { style: { display: 'flex', alignItems: 'center', width: '100%' } },
                  React.createElement('span', { style: { flex: 1, textAlign: id === 'delayDays' || id === 'workload' ? 'center' : undefined } }, columnLabel(id)),
                  id === 'plannedDate' && React.createElement('button', {
                    className: 'tl-sort-btn' + (sort !== 'none' ? ' tl-sort-btn--active' : ''),
                    title: t('sort.cycle'),
                    onClick: (e: React.MouseEvent) => {
                      e.stopPropagation();
                      setSectionSort(prev => ({
                        ...prev,
                        [sectionKey]: prev[sectionKey] === 'none' ? 'asc' : prev[sectionKey] === 'asc' ? 'desc' : 'none',
                      }));
                    },
                  }, sort === 'asc' ? '▲' : sort === 'desc' ? '▼' : '⇅'),
                  React.createElement('span', {
                    style: {
                      position: 'absolute', top: 0, right: 0, width: 6, height: '100%',
                      cursor: 'col-resize', userSelect: 'none',
                    },
                    onMouseDown: e => onResizeStart(id, e),
                  })))))),
          React.createElement('tbody', null,
            rows.map(r => {
              const d = dirty.get(r.id) ?? {};
              return React.createElement('tr', { key: r.id, className: 'tl-row' + (variant === 'delayed' ? ' tl-row--delayed' : ''), style: { height: rowHeight } },
                visibleColumns.map(id => {
                  const cell = renderCell(r, id, d);
                  const left = stickyLeft[id];
                  return left === undefined
                    ? React.cloneElement(cell, { key: id })
                    : React.cloneElement(cell, {
                        key: id,
                        className: cell.props.className + ' tl-td--sticky',
                        style: { ...cell.props.style, left },
                      });
                }));
            }),
            rows.length === 0 && React.createElement('tr', null, React.createElement('td', { className: 'tl-empty', colSpan: Math.max(1, visibleColumns.length) }, t('common.empty'))),
          ),
        ),
        ),
      ),
    );
  };

  const pageStyle = {
    zoom: pageZoom,
    width: '100%',
    height: '100%',
    '--tl-font-size': `${fontSize}px`,
    '--tl-row-height': `${rowHeight}px`,
  } as React.CSSProperties;

  return React.createElement('div', { className: 'tl-root' },
    React.createElement('div', { className: 'tl-page', style: pageStyle },
      React.createElement('div', { className: 'tl-toolbar' },
        React.createElement('div', { className: 'tl-grow' }),
        React.createElement('span', { className: 'tl-hint' }, t('reminder.scope')),
        React.createElement('span', { className: 'tl-hint' }, dirty.size > 0 ? tr('reminder.dirty', { count: String(dirty.size) }) : ''),
        React.createElement('button', {
          className: 'tl-btn' + (showPageSettings ? ' tl-btn--active' : ''),
          onClick: () => setShowPageSettings(v => !v),
        }, t('actions.pageSettings')),
        React.createElement('button', { className: 'tl-btn tl-btn--primary', disabled: dirty.size === 0, onClick: commit }, t('reminder.commit')),
      ),
      notice && React.createElement('div', { className: 'tl-notice' + (notice.error ? ' tl-notice--error' : ''), style: { margin: '8px 12px 0' }, onClick: () => setNotice(null) }, notice.text),
      React.createElement('div', { className: 'tl-reminder-scroll' },
        renderSection('reminder.thisWeek', 'thisWeek', thisWeekRows),
        renderSection('reminder.nextWeek', 'nextWeek', nextWeekRows),
        renderSection('reminder.delayed', 'delayed', delayedRows, 'delayed'),
        renderSection('reminder.doneThisWeek', 'doneThisWeek', doneRows),
      ),
    ),
    showPageSettings && React.createElement(PageSettingsModal, {
      t,
      columns: COLUMNS.map(id => ({
        id,
        label: columnLabel(id),
        visible: isVisible(id),
        onToggle: () => toggleColumn(id),
      })),
      frozenCount,
      onFrozenCountChange: setFrozenCount,
      typeOptions,
      onMoveType: moveType,
      onResetTypeOrder: resetTypeOrder,
      onClose: () => setShowPageSettings(false),
    }),
    React.createElement(ResizeGuide, { guide: resizeGuide }),
  );
}
