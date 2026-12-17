import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createColumnHelper, flexRender, getCoreRowModel, getExpandedRowModel, useReactTable } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { db } from '../db';
import { daysBetween, deriveAll, nameTooLong, subtreeIds, validateTask } from '../compute';
import { useLiveQuery, useToday } from '../hooks';
import { tr, type Translate } from '../i18n';
import { log } from '../logger';
import { useTablePrefs } from '../store';
import { allTaskTags, allTaskTypes, getTaskTypeOrder, orderTaskTypes, saveTaskTypeOrder } from '../options';
import { countValidConditions, evaluateFilter, loadFilter, saveFilter, type FilterGroup } from '../filter';
import { COLUMN_IDS, statusTone, taskTypeCode, taskTypeLabel, TASK_STATUSES, type ColumnId, type TaskDerived, type TaskRecord } from '../types';
import { exportCsv, exportJson } from '../export';
import { FilterPanel } from './FilterPanel';
import { ImportDialog } from './ImportDialog';
import { LogViewer } from './LogViewer';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { TagSelect } from './TagSelect';

/** 纯文本展示列：行内编辑，但不套常显控件描边。 */
const PLAIN_COLUMNS: ColumnId[] = ['taskId', 'name', 'owner', 'coOwner'];
const columnHelper = createColumnHelper<TaskDerived>();
/** 表头最小宽度 = 文案宽度 + 左右内边距 16 + 拖拽柄 6 + 右边框 1。 */
const HEADER_CHROME_WIDTH = 23;
/** 计划完成列头的排序图标占位宽度。 */
const SORT_ICON_WIDTH = 16;

/** 测量表头文案宽度，保证列宽不小于表头本身。 */
function measureHeaderWidth(label: string): number {
  let textWidth = 0;
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
      ctx.font = `600 12px ${family}`;
      textWidth = ctx.measureText(label).width;
    }
  } catch {
    /* 测量失败时回退估算 */
  }
  if (!textWidth) textWidth = label.length * 12;
  return Math.ceil(textWidth) + HEADER_CHROME_WIDTH;
}

type EditableKind = 'text' | 'number' | 'date' | 'select';

interface SelectOption { label: string; value: string }

interface EditableProps {
  value: string | number | null;
  kind: EditableKind;
  options?: readonly SelectOption[];
  cellClass?: string;
  title?: string;
  /** 与展开箭头、行内操作按钮同行时使用，避免占满整行。 */
  flex?: boolean;
  /** 纯文本展示，不加常显控件描边。 */
  plain?: boolean;
  /** 下拉框附加 class，按当前值计算。 */
  selectClass?: (value: string) => string;
  onCommit: (raw: string) => void;
}

function EditableCell(props: EditableProps) {
  const { value, kind, options, cellClass, title, flex, plain, selectClass, onCommit } = props;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const finishedRef = useRef(false);
  const initial = value === null || value === undefined ? '' : String(value);

  // 下拉字段常驻 select，单击即可展开选项，省去先进入编辑态的一次点击。
  if (kind === 'select') {
    return React.createElement('select', {
      className: 'tl-select tl-cell-select' + (selectClass ? ' ' + selectClass(initial) : ''),
      value: initial,
      title: title,
      onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onCommit(e.target.value),
    }, (options ?? []).map(o => React.createElement('option', { key: o.value, value: o.value }, o.label)));
  }

  const start = () => {
    finishedRef.current = false;
    setDraft(initial);
    setEditing(true);
  };
  const commit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setEditing(false);
    if (draft !== initial) onCommit(draft);
  };
  const cancel = () => {
    finishedRef.current = true;
    setEditing(false);
  };

  if (editing) {
    return React.createElement('input', {
      className: 'tl-cell-input',
      autoFocus: true,
      type: kind === 'number' ? 'number' : kind === 'date' ? 'date' : 'text',
      value: draft,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') commit();
        else if (e.key === 'Escape') cancel();
      },
    });
  }
  const className = 'tl-cell-edit'
    + (flex ? ' tl-cell-edit--flex' : '')
    + (plain ? ' tl-cell-edit--plain' : '')
    + (cellClass ? ` ${cellClass}` : '');
  return React.createElement('span', { className, title: title, onClick: start }, initial || '\u00A0');
}

interface Props { t: Translate }

export function TaskLedgerView(props: Props) {
  const { t } = props;
  const today = useToday();
  const records = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const derived = useMemo(() => {
    try {
      return deriveAll(records, today);
    } catch (err) {
      log('error', 'deriveAll', `deriveAll failed on ${records.length} records`, err);
      throw err;
    }
  }, [records, today]);
  const idSet = useMemo(() => new Set(records.map(r => r.id)), [records]);
  const taskTypeOptions = useMemo(() => allTaskTypes(records), [records]);
  const headerMinSize = useMemo(() => {
    const map: Record<string, number> = { __select: 32 };
    for (const colId of COLUMN_IDS) {
      map[colId] = measureHeaderWidth(t(`columns.${colId}`)) + (colId === 'plannedDate' ? SORT_ICON_WIDTH : 0);
    }
    return map;
  }, [t]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drawer, setDrawer] = useState<{ mode: 'create' | 'edit'; parentId?: string | null; presetTaskType?: string | null; initial?: TaskDerived | null } | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [showPageSettings, setShowPageSettings] = useState(false);
  const [plannedSort, setPlannedSort] = useState<'none' | 'asc' | 'desc'>('none');
  const [typeOrder, setTypeOrder] = useState<string[]>(() => getTaskTypeOrder());
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [completeDialog, setCompleteDialog] = useState<{ id: string; actualDate: string; workload: string; isLeaf: boolean; error?: string } | null>(null);
  const [showFilter, setShowFilter] = useState(false);
  const [filter, setFilter] = useState<FilterGroup>(() => loadFilter());
  const updateFilter = (next: FilterGroup) => { setFilter(next); saveFilter(next); };
  const validFilterCount = useMemo(() => countValidConditions(filter), [filter]);
  const tagOptions = useMemo(() => allTaskTags(records), [records]);

  // 任务类型排序：用户自定义顺序 → 默认名称顺序 → 其余。
  const orderedTypes = useMemo(() => orderTaskTypes(taskTypeOptions, typeOrder), [taskTypeOptions, typeOrder]);
  const typeRank = useMemo(() => {
    const rank = new Map<string, number>();
    orderedTypes.forEach((option, index) => rank.set(option.code, index));
    return rank;
  }, [orderedTypes]);
  const compareTasks = useCallback((a: TaskDerived, b: TaskDerived) => {
    const ra = typeRank.get(taskTypeCode(a.taskType)) ?? Number.MAX_SAFE_INTEGER;
    const rb = typeRank.get(taskTypeCode(b.taskType)) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return (a.taskId || '').localeCompare(b.taskId || '', undefined, { numeric: true });
  }, [typeRank]);
  // 计划完成排序生效时优先按计划完成比较（空值始终排在最后），相同再按任务类型顺序 → 任务ID。
  const sortComparator = useCallback((a: TaskDerived, b: TaskDerived) => {
    if (plannedSort !== 'none') {
      const pa = a.plannedDate || '';
      const pb = b.plannedDate || '';
      if (pa !== pb) {
        if (!pa) return 1;
        if (!pb) return -1;
        const cmp = pa < pb ? -1 : 1;
        return plannedSort === 'asc' ? cmp : -cmp;
      }
    }
    return compareTasks(a, b);
  }, [plannedSort, compareTasks]);
  const moveType = (code: string, delta: number) => {
    const list = orderedTypes.map(option => option.code);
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

  const columnSizing = useTablePrefs(s => s.columnSizing);
  const columnVisibility = useTablePrefs(s => s.columnVisibility);
  const setColumnSizing = useTablePrefs(s => s.setColumnSizing);
  const setColumnVisibility = useTablePrefs(s => s.setColumnVisibility);
  const frozenCount = useTablePrefs(s => s.frozenCount);
  const setFrozenCount = useTablePrefs(s => s.setFrozenCount);
  const fontSize = useTablePrefs(s => s.fontSize);
  const rowHeight = useTablePrefs(s => s.rowHeight);
  const pageZoom = useTablePrefs(s => s.pageZoom);
  const setFontSize = useTablePrefs(s => s.setFontSize);
  const setRowHeight = useTablePrefs(s => s.setRowHeight);
  const setPageZoom = useTablePrefs(s => s.setPageZoom);

  const childrenMap = useMemo(() => {
    const m = new Map<string, TaskDerived[]>();
    for (const r of derived) {
      if (!r.parentId) continue;
      const list = m.get(r.parentId) ?? [];
      list.push(r);
      m.set(r.parentId, list);
    }
    for (const list of m.values()) list.sort(sortComparator);
    return m;
  }, [derived, sortComparator]);

  const quickHitSet = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length === 0) return null;
    const hits = new Set<string>();
    for (const r of derived) {
      const okText = (r.name ?? '').toLowerCase().includes(q)
        || (r.owner ?? '').toLowerCase().includes(q)
        || (r.coOwner ?? '').toLowerCase().includes(q)
        || (r.id ?? '').toLowerCase().includes(q)
        || (r.taskId ?? '').toLowerCase().includes(q)
        || (r.taskType ?? '').toLowerCase().includes(q)
        || (r.taskTag ?? '').toLowerCase().includes(q);
      if (okText) hits.add(r.id);
    }
    return hits;
  }, [derived, search]);

  const filterHits = useMemo(
    () => evaluateFilter(derived, filter, today),
    [derived, filter, today],
  );
  const hitSet = useMemo(() => {
    if (!quickHitSet && !filterHits) return null;
    if (!quickHitSet) return filterHits;
    if (!filterHits) return quickHitSet;
    const merged = new Set<string>();
    for (const id of quickHitSet) if (filterHits.has(id)) merged.add(id);
    return merged;
  }, [quickHitSet, filterHits]);

  // 批量操作只作用于当前仍命中的选中项，避免筛选收窄后误操作已隐藏行。
  const activeSelected = useMemo(() => {
    if (!hitSet) return selected;
    const next = new Set<string>();
    for (const id of selected) if (hitSet.has(id)) next.add(id);
    return next;
  }, [selected, hitSet]);

  const visibleIds = useMemo(() => {
    if (!hitSet) return null;
    // 命中集合 + 祖先路径：对每个命中沿 parentId 上溯，把祖先加入可见集。
    const ids = new Set(hitSet);
    for (const r of derived) {
      if (!hitSet.has(r.id)) continue;
      let p = r.parentId;
      while (p && !ids.has(p)) {
        ids.add(p);
        p = derived.find(x => x.id === p)?.parentId ?? null;
      }
    }
    return ids;
  }, [hitSet, derived]);

  const roots = useMemo(() => {
    return derived.filter(r => {
      if (visibleIds && !visibleIds.has(r.id)) return false;
      if (!r.parentId) return true;
      if (!idSet.has(r.parentId)) return true; // 悬空上级：作为根渲染并标红
      return visibleIds ? !visibleIds.has(r.parentId) : false;
    }).sort(sortComparator);
  }, [derived, visibleIds, idSet, sortComparator]);

  const filteredChildren = useMemo(() => {
    if (!visibleIds) return childrenMap;
    const m = new Map<string, TaskDerived[]>();
    for (const [pid, list] of childrenMap) {
      const kept = list.filter(r => visibleIds.has(r.id));
      if (kept.length) m.set(pid, kept);
    }
    return m;
  }, [childrenMap, visibleIds]);

  const selectableIds = useMemo(() => {
    return derived.filter(r => {
      if (visibleIds && !visibleIds.has(r.id)) return false;
      if (hitSet && !hitSet.has(r.id)) return false;
      return true;
    }).map(r => r.id);
  }, [derived, visibleIds, hitSet]);

  /** 每个任务相对根任务的层级，用于名称列逐级缩进。 */
  const depthMap = useMemo(() => {
    const byId = new Map(derived.map(r => [r.id, r]));
    const depths = new Map<string, number>();
    for (const r of derived) {
      let depth = 0;
      let cur = r.parentId;
      let guard = 0;
      while (cur && guard < 20) {
        const parent = byId.get(cur);
        if (!parent) break;
        depth++;
        cur = parent.parentId;
        guard++;
      }
      depths.set(r.id, depth);
    }
    return depths;
  }, [derived]);

  const patchCell = (id: string, field: keyof TaskDerived, raw: string) => {
    const record = records.find(r => r.id === id);
    if (!record) return;
    if (field === 'name' && nameTooLong(raw)) {
      setNotice({ text: tr('validation.nameTooLong'), error: true });
      return;
    }
    // 日期/数值空串转 null；文本字段保持空串，避免 null 在筛选/展示中崩溃。
    const isDate = field === 'plannedDate' || field === 'actualDate' || field === 'lastUpdated';
    const value: unknown = field === 'workload' ? (raw === '' ? null : Number(raw))
      : isDate ? (raw === '' ? null : raw)
      : raw;
    const next = { ...record, workload: derived.find(r => r.id === id)?.workload ?? record.workload, [field]: value } as TaskDerived;
    const problems = validateTask(next, records, { forId: id });
    if (problems.length) {
      setNotice({ text: tr('validation.editReverted') + ': ' + problems.map(p => tr(p.messageKey, p.params)).join('; '), error: true });
      return;
    }
    void db.tasks.update(id, { [field]: value } as Partial<TaskDerived>);
  };

  /** 状态改为已完成时弹出补充框：实际完成与工时沿用已有值作为默认值。 */
  const openCompleteDialog = (row: TaskDerived) => {
    setCompleteDialog({
      id: row.id,
      actualDate: row.actualDate ?? '',
      workload: row.workload === null || row.workload === undefined ? '' : String(row.workload),
      isLeaf: row.isLeaf,
    });
  };

  const confirmComplete = () => {
    if (!completeDialog) return;
    const record = records.find(r => r.id === completeDialog.id);
    if (!record) {
      setCompleteDialog(null);
      return;
    }
    const actualDate = completeDialog.actualDate || null;
    const workload = completeDialog.isLeaf
      ? (completeDialog.workload === '' ? null : Number(completeDialog.workload))
      : record.workload;
    const next = { ...record, status: '已完成', actualDate, workload } as TaskDerived;
    const problems = validateTask(next, records, { forId: record.id });
    if (problems.length) {
      setCompleteDialog({ ...completeDialog, error: problems.map(p => tr(p.messageKey, p.params)).join('; ') });
      return;
    }
    void db.tasks.update(record.id, {
      status: '已完成' as const,
      actualDate,
      ...(completeDialog.isLeaf ? { workload } : {}),
    } as Partial<TaskDerived>);
    setCompleteDialog(null);
  };

  const columns = useMemo(() => {
    const editableStatus: ColumnId[] = ['taskType', 'taskId', 'name', 'owner', 'coOwner', 'status', 'plannedDate', 'actualDate', 'workload', 'progress', 'riskNext', 'deliverable', 'lastUpdated'];
    const defs: any[] = [];

    defs.push(columnHelper.display({
      id: '__select',
      size: 32,
      header: () => {
        const all = selectableIds.length > 0 && selectableIds.every(id => selected.has(id));
        return React.createElement('input', {
          type: 'checkbox', className: 'tl-checkbox', checked: all,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
            setSelected(prev => {
              const n = new Set(prev);
              for (const id of selectableIds) { if (e.target.checked) n.add(id); else n.delete(id); }
              return n;
            });
          },
        });
      },
      cell: info => React.createElement('input', {
        type: 'checkbox', className: 'tl-checkbox',
        disabled: !!(hitSet && !hitSet.has(info.row.original.id)),
        checked: selected.has(info.row.original.id),
        onChange: e => {
          const id = info.row.original.id;
          setSelected(prev => {
            const n = new Set(prev);
            if (e.target.checked) n.add(id); else n.delete(id);
            return n;
          });
        },
      }),
      enableResizing: false,
    }));

    for (const colId of COLUMN_IDS) {
      const isName = colId === 'name';
      const editable = editableStatus.includes(colId);
      const kind: EditableKind = colId === 'status' || colId === 'taskType' ? 'select'
        : colId === 'workload' ? 'number'
        : colId === 'plannedDate' || colId === 'actualDate' || colId === 'lastUpdated' ? 'date'
        : 'text';
      defs.push(columnHelper.accessor(colId as any, {
        id: colId,
        header: info => React.createElement('div', { style: { display: 'flex', alignItems: 'center', width: '100%' } },
          React.createElement('span', { style: { flex: 1 } }, t(`columns.${colId}`)),
          colId === 'plannedDate' && React.createElement('button', {
            className: 'tl-sort-btn' + (plannedSort !== 'none' ? ' tl-sort-btn--active' : ''),
            title: t('sort.cycle'),
            onClick: (e: React.MouseEvent) => {
              e.stopPropagation();
              setPlannedSort(prev => prev === 'none' ? 'asc' : prev === 'asc' ? 'desc' : 'none');
            },
          }, plannedSort === 'asc' ? '▲' : plannedSort === 'desc' ? '▼' : '⇅'),
          // 手柄覆盖右侧内边距并压住分隔线，贴近边框悬停即可触发调整样式。
          React.createElement('div', {
            onMouseDown: info.header.getResizeHandler(),
            onTouchStart: info.header.getResizeHandler(),
            style: { position: 'absolute', top: 0, bottom: 0, right: -4, width: 12, cursor: 'col-resize' },
          })),
        size: Math.max(headerMinSize[colId] ?? 0, colId === 'name' ? 260
          : colId === 'id' ? 150
          : colId === 'parentId' ? 150
          : colId === 'taskType' ? 140
          : colId === 'delayDays' || colId === 'isLeaf' ? 90
          : 130),
        // 名称列还承载展开箭头与行内按钮，保留一个可用的最小宽度。
        minSize: isName ? Math.max(headerMinSize[colId], 260) : headerMinSize[colId],
        enableResizing: true,
        cell: info => {
          const row = info.row.original;
          const value = row[colId as keyof TaskDerived];
          let cellClass = '';
          if (colId === 'parentId' && row.parentId && !idSet.has(row.parentId)) cellClass = 'tl-cell--error';
          if (colId === 'actualDate' && row.status === '已完成' && !row.actualDate) cellClass = 'tl-cell--error';
          if (colId === 'lastUpdated') {
            const d = row.lastUpdated ? row.lastUpdated.slice(0, 10) : null;
            if (!d || daysBetween(d, today) > 14) cellClass = 'tl-cell--warn';
          }
          if (colId === 'delayDays' && row.delayDays > 0) cellClass = 'tl-cell--warn';
          if (isName) {
            const kids = filteredChildren.get(row.id) ?? [];
            const hasKids = kids.length > 0;
            const isExpanded = !!info.row.getIsExpanded();
            const isRootRow = !row.parentId || !idSet.has(row.parentId);
            const boldClass = isRootRow ? 'tl-cell--bold' : '';
            const depth = depthMap.get(row.id) ?? 0;
            const nameCellClass = [cellClass, boldClass].filter(Boolean).join(' ');
            return React.createElement('div', {
              style: { display: 'flex', alignItems: 'center', width: '100%', boxSizing: 'border-box', paddingLeft: depth * 12 },
            },
              hasKids
                ? React.createElement('span', { className: 'tl-expand', onClick: () => info.row.toggleExpanded() }, isExpanded ? '▾' : '▸')
                : React.createElement('span', { className: 'tl-expand', style: { visibility: 'hidden' } }, '▸'),
              editable
                ? React.createElement(EditableCell, {
                    value: value as string | number | null, kind: 'text',
                    title: String(value ?? ''), cellClass: nameCellClass, flex: true, plain: true,
                    onCommit: raw => patchCell(row.id, 'name', raw),
                  })
                : React.createElement('span', { className: nameCellClass }, String(value ?? '')),
              React.createElement('button', {
                className: 'tl-btn', title: t('actions.addChild'),
                style: { padding: '0 6px', fontSize: 11 },
                onClick: (e: React.MouseEvent) => { e.stopPropagation(); setDrawer({ mode: 'create', parentId: row.id, presetTaskType: row.taskType }); },
              }, '＋'),
              React.createElement('button', {
                className: 'tl-btn', title: t('actions.edit'),
                style: { padding: '0 6px', fontSize: 11, marginLeft: 4 },
                onClick: (e: React.MouseEvent) => { e.stopPropagation(); setDrawer({ mode: 'edit', initial: row }); },
              }, '✎'),
            );
          }
          if (colId === 'taskTag') {
            return React.createElement(TagSelect, {
              value: row.taskTag ?? '',
              options: tagOptions,
              onChange: next => { if (next !== row.taskTag) patchCell(row.id, 'taskTag', next); },
            });
          }
          if (colId === 'workload' && !row.isLeaf) {
            // 父节点工时由子节点自动汇总，表格内只读展示。
            const display = value === null || value === undefined ? '' : String(value);
            return React.createElement('span', { className: 'tl-cell--bold', title: t('detail.parentWorkloadAuto') }, display || '\u00A0');
          }
          if (!editable) {
            if (colId === 'isLeaf') {
              const label = row.isLeaf ? t('common.yes') : t('common.no');
              return React.createElement('span', { className: cellClass, title: label }, label);
            }
            if (colId === 'delayDays') {
              const v = row.delayDays > 0 ? String(row.delayDays) : '';
              return React.createElement('span', { className: cellClass, title: v }, v || '\u00A0');
            }
            const display = value === null || value === undefined ? '' : String(value);
            return React.createElement('span', { className: cellClass, title: display }, display || '\u00A0');
          }
          let options: readonly SelectOption[] | undefined;
          let displayValue: string | number | null = value as string | number | null;
          let selectTitle: string | undefined;
          let selectClass: ((draft: string) => string) | undefined;
          if (colId === 'status') {
            options = TASK_STATUSES.map(s => ({ label: t(`status.${s}`), value: s }));
            displayValue = value as string;
            selectTitle = t(`status.${value as string}`);
            selectClass = draft => `tl-select--pill tl-tone--${statusTone(draft)}`;
          }
          if (colId === 'taskType') {
            options = taskTypeOptions.map(o => ({ label: o.name === o.code ? o.code : `${o.name}（${o.code}）`, value: o.code }));
            displayValue = value as string;
            selectTitle = taskTypeLabel(value, taskTypeOptions);
          }
          return React.createElement(EditableCell, {
            value: displayValue, kind, options, cellClass,
            plain: PLAIN_COLUMNS.includes(colId), selectClass,
            title: selectTitle ?? String(displayValue ?? ''),
            onCommit: raw => {
              // 状态改为已完成：先弹框补充实际完成与工时，确认后再落库。
              if (colId === 'status' && raw === '已完成') {
                openCompleteDialog(row);
                return;
              }
              patchCell(row.id, colId, raw);
            },
          });
        },
      }));
    }
    return defs;
  }, [t, selected, idSet, filteredChildren, today, records, selectableIds, hitSet, taskTypeOptions, tagOptions, headerMinSize, depthMap, plannedSort]);

  const table = useReactTable({
    data: roots,
    columns,
    state: { expanded, columnVisibility, columnSizing },
    onExpandedChange: setExpanded,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    getRowId: row => row.id,
    getSubRows: row => filteredChildren.get(row.id) ?? [],
    getCoreRowModel: getCoreRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    autoResetExpanded: false,
    columnResizeMode: 'onChange',
  });

  const visibleLeafColumns = table.getVisibleLeafColumns();
  const tableWidth = visibleLeafColumns.reduce((sum, col) => sum + col.getSize(), 0);
  // 横向滚动时冷冻复选框列 + 用户配置的前 N 个可见数据列，其余列在冻结区下方滑动。
  const selectColumn = visibleLeafColumns.find(col => col.id === '__select');
  const stickyLeft: Record<string, number> = {};
  let stickyOffset = 0;
  if (selectColumn) {
    stickyLeft[selectColumn.id] = 0;
    stickyOffset = selectColumn.getSize();
  }
  for (const col of visibleLeafColumns.filter(col => col.id !== '__select').slice(0, frozenCount)) {
    stickyLeft[col.id] = stickyOffset;
    stickyOffset += col.getSize();
  }
  const rows = table.getRowModel().rows;
  const parentRef = useRef<HTMLDivElement | null>(null);
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowHeight,
    overscan: 16,
  });
  // 行高变化时清空已缓存的行尺寸，让虚拟列表按新行高重新布局。
  useEffect(() => {
    rowVirtualizer.measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowHeight]);

  const doDelete = () => {
    if (activeSelected.size === 0) return;
    const toDelete = new Set(activeSelected);
    for (const id of activeSelected) {
      for (const d of subtreeIds(id, records)) toDelete.add(d);
    }
    if (!window.confirm(tr('validation.deleteConfirm', { count: String(activeSelected.size) }))) return;
    void db.transaction('rw', db.tasks, async () => {
      await db.tasks.bulkDelete(Array.from(toDelete));
    }).then(() => {
      setSelected(new Set());
      setNotice({ text: tr('actions.deleted', { count: String(toDelete.size) }) });
    });
  };

  const openImport = () => setImportOpen(true);
  const doImport = async (rows: TaskRecord[]) => {
    log('info', 'import', `importing ${rows.length} rows`);
    try {
      await db.transaction('rw', db.tasks, async () => { await db.tasks.bulkAdd(rows); });
    } catch (err) {
      log('error', 'import', `bulkAdd failed (${rows.length} rows)`, err);
      throw err;
    }
    log('info', 'import', `imported ${rows.length} rows ok`);
    setNotice({ text: tr('import.success', { count: String(rows.length) }) });
  };

  const exportScope = useMemo(() => (hitSet ? derived.filter(r => hitSet.has(r.id)) : derived), [derived, hitSet]);

  const doExport = (format: 'csv' | 'json') => {
    if (format === 'csv') exportCsv(exportScope);
    else exportJson(exportScope);
    setNotice({ text: tr('export.success', { count: String(exportScope.length) }) });
    setExportOpen(false);
  };

  const rowClass = (row: TaskDerived): string => {
    const cls = ['tl-row'];
    if (row.isDelayed === '是') cls.push('tl-row--delayed');
    else if (row.status === '暂停') cls.push('tl-row--paused');
    if (hitSet && !hitSet.has(row.id)) cls.push('tl-row--ancestor');
    if (selected.has(row.id)) cls.push('tl-row--selected');
    return cls.join(' ');
  };

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();

  const settingRange = (
    labelKey: string,
    value: number,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    onChange: (v: number) => void,
  ) => React.createElement('label', { className: 'tl-settings-field' },
    React.createElement('span', null, t(labelKey)),
    React.createElement('input', {
      type: 'range', className: 'tl-range', min, max, step, value,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(Number(e.target.value)),
    }),
    React.createElement('span', { className: 'tl-settings-value' }, format(value)));

  // 页面缩放通过 CSS zoom 作用于内容区；弹窗与抽屉在缩放容器之外，保持正常视口定位。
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
        React.createElement('input', { className: 'tl-input', placeholder: t('filter.placeholder'), value: search, onChange: e => setSearch(e.target.value), style: { width: 220 } }),
        React.createElement('button', {
          className: 'tl-btn' + (showFilter ? ' tl-btn--active' : ''),
          onClick: () => setShowFilter(v => !v),
        }, t('actions.filter'), validFilterCount > 0 && React.createElement('span', { className: 'tl-filter-badge' }, String(validFilterCount))),
        React.createElement('button', { className: 'tl-btn', onClick: () => { setExpanded({}); } }, t('actions.collapseAll')),
        React.createElement('button', { className: 'tl-btn', onClick: () => { const all: Record<string, boolean> = {}; records.forEach(r => { if (childrenMap.has(r.id)) all[r.id] = true; }); setExpanded(all); } }, t('actions.expandAll')),
        React.createElement('div', { className: 'tl-grow' }),
        React.createElement('button', {
          className: 'tl-btn' + (showPageSettings ? ' tl-btn--active' : ''),
          onClick: () => setShowPageSettings(v => !v),
        }, t('actions.pageSettings')),
        React.createElement('button', { className: 'tl-btn', disabled: activeSelected.size === 0, onClick: doDelete }, t('actions.delete')),
        React.createElement('button', { className: 'tl-btn', onClick: () => setExportOpen(true) }, t('actions.export')),
        React.createElement('button', { className: 'tl-btn', onClick: openImport }, t('actions.import')),
        React.createElement('button', { className: 'tl-btn', onClick: () => setLogOpen(true) }, t('log.title')),
        React.createElement('button', { className: 'tl-btn tl-btn--primary', onClick: () => setDrawer({ mode: 'create', parentId: null }) }, t('actions.add')),
      ),
      showFilter && React.createElement(FilterPanel, {
        t,
        filter,
        onChange: updateFilter,
        onClose: () => setShowFilter(false),
        matchCount: hitSet ? hitSet.size : derived.length,
        total: derived.length,
        taskTypes: taskTypeOptions,
        tags: tagOptions,
      }),
      notice && React.createElement('div', { className: 'tl-notice' + (notice.error ? ' tl-notice--error' : ''), style: { margin: '8px 12px 0' }, onClick: () => setNotice(null) }, notice.text),
      React.createElement('div', { className: 'tl-table-wrap', ref: parentRef },
        React.createElement('div', { style: { height: totalSize, position: 'relative', minWidth: '100%' } },
          React.createElement('table', { className: 'tl-table', style: { width: tableWidth } },
            React.createElement('thead', null,
              table.getHeaderGroups().map(hg => React.createElement('tr', { key: hg.id },
                hg.headers.map(header => React.createElement('th', {
                  key: header.id,
                  className: 'tl-th' + (stickyLeft[header.column.id] !== undefined ? ' tl-th--sticky' : ''),
                  style: {
                    width: header.getSize(),
                    ...(stickyLeft[header.column.id] !== undefined ? { left: stickyLeft[header.column.id] } : {}),
                  },
                }, flexRender(header.column.columnDef.header, header.getContext())))))),
            React.createElement('tbody', null,
              virtualItems.length > 0 && React.createElement('tr', { style: { height: virtualItems[0].start } }),
              virtualItems.map(vi => {
                const row = rows[vi.index];
                return React.createElement('tr', { key: row.id, className: rowClass(row.original), style: { height: rowHeight } },
                  row.getVisibleCells().map(cell => React.createElement('td', {
                    key: cell.id,
                    className: 'tl-td' + (stickyLeft[cell.column.id] !== undefined ? ' tl-td--sticky' : ''),
                    style: {
                      width: cell.column.getSize(),
                      ...(stickyLeft[cell.column.id] !== undefined ? { left: stickyLeft[cell.column.id] } : {}),
                    },
                  }, flexRender(cell.column.columnDef.cell, cell.getContext()))));
              }),
              virtualItems.length > 0 && React.createElement('tr', { style: { height: Math.max(0, totalSize - virtualItems[virtualItems.length - 1].end) } }),
            ),
          ),
        ),
        rows.length === 0 && React.createElement('div', { className: 'tl-empty' }, t('common.empty')),
      ),
    ),
    showPageSettings && React.createElement('div', { className: 'tl-modal-overlay' },
      React.createElement('div', { className: 'tl-modal', style: { width: 'min(640px, 100%)' } },
        React.createElement('div', { className: 'tl-modal-head' },
          React.createElement('strong', null, t('pageSettings.title'))),
        React.createElement('div', { className: 'tl-modal-body' },
          React.createElement('div', { className: 'tl-settings-group' },
            React.createElement('div', { className: 'tl-settings-title' }, t('pageSettings.display')),
            React.createElement('div', { className: 'tl-settings-grid' },
              settingRange('pageSettings.fontSize', fontSize, 8, 18, 1, v => `${v}px`, setFontSize),
              settingRange('pageSettings.rowHeight', rowHeight, 28, 80, 1, v => `${v}px`, setRowHeight),
              settingRange('pageSettings.pageZoom', Math.round(pageZoom * 100), 20, 200, 5, v => `${v}%`, v => setPageZoom(v / 100)))),
          React.createElement('div', { className: 'tl-settings-group' },
            React.createElement('div', { className: 'tl-settings-title' }, t('pageSettings.columns')),
            React.createElement('label', { className: 'tl-settings-field', style: { marginBottom: 8 } },
              t('columns.frozenCount'),
              React.createElement('select', {
                className: 'tl-select', value: frozenCount,
                onChange: e => setFrozenCount(Number(e.target.value)),
              }, [0, 1, 2, 3, 4, 5, 6].map(n => React.createElement('option', { key: n, value: n }, String(n))))),
            React.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px 16px' } },
              table.getAllLeafColumns().filter(c => c.id !== '__select').map(col => React.createElement('label', { key: col.id, style: { fontSize: 12, display: 'inline-flex', gap: 4, alignItems: 'center' } },
                React.createElement('input', { type: 'checkbox', className: 'tl-checkbox', checked: col.getIsVisible(), onChange: col.getToggleVisibilityHandler() }),
                t(`columns.${col.id}`))))),
          React.createElement('div', { className: 'tl-settings-group' },
            React.createElement('div', { className: 'tl-settings-title', style: { display: 'flex', alignItems: 'center', gap: 8 } },
              React.createElement('span', { style: { flex: 1 } }, t('pageSettings.typeOrder')),
              React.createElement('button', { className: 'tl-btn', style: { padding: '0 8px', fontSize: 12, fontWeight: 400 }, onClick: resetTypeOrder }, t('typeOrder.reset'))),
            React.createElement('div', { className: 'tl-hint', style: { padding: '0 0 6px' } }, t('typeOrder.hint')),
            React.createElement('div', { style: { maxHeight: 240, overflow: 'auto' } },
              orderedTypes.map((option, index) => React.createElement('div', { key: option.code, style: { display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0', fontSize: 12 } },
                React.createElement('span', { style: { flex: 1 } }, option.name === option.code ? option.code : `${option.name}（${option.code}）`),
                React.createElement('button', { className: 'tl-btn', disabled: index === 0, title: t('typeOrder.moveUp'), style: { padding: '0 8px', fontSize: 12 }, onClick: () => moveType(option.code, -1) }, '↑'),
                React.createElement('button', { className: 'tl-btn', disabled: index === orderedTypes.length - 1, title: t('typeOrder.moveDown'), style: { padding: '0 8px', fontSize: 12 }, onClick: () => moveType(option.code, 1) }, '↓')))))),
        React.createElement('div', { className: 'tl-modal-foot' },
          React.createElement('button', { className: 'tl-btn', onClick: () => setShowPageSettings(false) }, t('common.close'))))),
    drawer && React.createElement(TaskDetailDrawer, {
      t,
      mode: drawer.mode,
      parentId: drawer.parentId,
      presetTaskType: drawer.presetTaskType,
      initial: (drawer.initial ?? null) as any,
      existing: records,
      onClose: () => setDrawer(null),
      onSave: async (record, isNew) => {
        if (isNew) await db.tasks.add(record);
        else await db.tasks.update(record.id, record);
      },
    }),
    completeDialog && React.createElement('div', { className: 'tl-modal-overlay' },
      React.createElement('div', { className: 'tl-modal', style: { width: 'min(420px, 100%)' } },
        React.createElement('div', { className: 'tl-modal-head' },
          React.createElement('strong', null, t('complete.title'))),
        React.createElement('div', { className: 'tl-modal-body' },
          React.createElement('div', { className: 'tl-hint', style: { padding: '0 0 10px' } }, t('complete.hint')),
          React.createElement('div', { className: 'tl-field' },
            React.createElement('label', null, t('columns.actualDate')),
            React.createElement('input', {
              className: 'tl-input', type: 'date', value: completeDialog.actualDate,
              onChange: e => setCompleteDialog({ ...completeDialog, actualDate: e.target.value, error: undefined }),
            })),
          completeDialog.isLeaf && React.createElement('div', { className: 'tl-field' },
            React.createElement('label', null, t('columns.workload')),
            React.createElement('input', {
              className: 'tl-input', type: 'number', value: completeDialog.workload,
              onChange: e => setCompleteDialog({ ...completeDialog, workload: e.target.value, error: undefined }),
            })),
          completeDialog.error && React.createElement('div', { className: 'tl-notice tl-notice--error' }, completeDialog.error)),
        React.createElement('div', { className: 'tl-modal-foot' },
          React.createElement('button', { className: 'tl-btn', onClick: () => setCompleteDialog(null) }, t('common.cancel')),
          React.createElement('button', { className: 'tl-btn tl-btn--primary', onClick: confirmComplete }, t('common.confirm'))))),
    importOpen && React.createElement(ImportDialog, {
      t,
      existing: records,
      onClose: () => setImportOpen(false),
      onImport: doImport,
    }),
    exportOpen && React.createElement('div', { className: 'tl-modal-overlay' },
      React.createElement('div', { className: 'tl-modal', style: { width: 'min(420px, 100%)' } },
        React.createElement('div', { className: 'tl-modal-head' },
          React.createElement('strong', null, t('export.title'))),
        React.createElement('div', { className: 'tl-modal-body' },
          React.createElement('div', { style: { fontSize: 12 } }, t('export.count', { count: String(exportScope.length) })),
          hitSet ? React.createElement('div', { className: 'tl-hint', style: { padding: '6px 0 0' } }, t('export.scopeHit')) : null),
        React.createElement('div', { className: 'tl-modal-foot' },
          React.createElement('button', { className: 'tl-btn', onClick: () => setExportOpen(false) }, t('common.cancel')),
          React.createElement('button', { className: 'tl-btn tl-btn--primary', onClick: () => doExport('csv') }, t('export.csv')),
          React.createElement('button', { className: 'tl-btn', onClick: () => doExport('json') }, t('export.json'))))),
    logOpen && React.createElement(LogViewer, { t, onClose: () => setLogOpen(false) }),
  );
}

