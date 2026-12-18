import React, { useRef, useState } from 'react';

export type EditableKind = 'text' | 'number' | 'date' | 'select';

export interface SelectOption { label: string; value: string }

export interface EditableProps {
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

export function EditableCell(props: EditableProps) {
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
