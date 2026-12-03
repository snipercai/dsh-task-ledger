import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { executePlan, planActions, type PlanResult, type PlanRow } from '../chat/actions';
import { buildChatPrompt, buildLedgerSnapshot, USER_QUESTION_MARKER } from '../chat/context';
import { parseActionBlock, stripActionBlocks } from '../chat/protocol';
import { deriveAll } from '../compute';
import { db } from '../db';
import { useLiveQuery, useToday } from '../hooks';
import type { Translate } from '../i18n';
import type { TaskRecord } from '../types';

const SESSION_KEY = 'dsh-task-ledger:chat-session-id';
const COLLAPSED_KEY = 'dsh-task-ledger:chat-collapsed';
const HINT_KEY = 'dsh-task-ledger:chat-hint-dismissed';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  error?: boolean;
}

interface Props {
  t: Translate;
  sessions?: any;
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    if (value) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // localStorage 不可用时忽略。
  }
}

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content
    .filter((block: any) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block: any) => block.text as string)
    .join('');
}

/** 从事件窗口投影出可展示的用户/助手消息；忽略工具调用与合成上下文。 */
function projectMessages(entries: readonly any[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const entry of entries) {
    if (!entry || entry.type !== 'event') continue;
    const event = entry.event;
    if (!event) continue;
    if (event.type === 'user/message') {
      const message = event.data;
      if (message?.source?.kind !== 'user') continue;
      const text = textOf(message.content);
      const at = text.lastIndexOf(USER_QUESTION_MARKER);
      out.push({
        id: `u-${event.seq}`,
        role: 'user',
        text: at >= 0 ? text.slice(at + USER_QUESTION_MARKER.length).trim() : text,
      });
    } else if (event.type === 'assistant/message') {
      const text = stripActionBlocks(textOf(event.data?.message?.content));
      if (text) out.push({ id: `a-${event.seq}`, role: 'assistant', text });
    }
  }
  return out;
}

function lastAssistantTextBefore(entries: readonly any[], seq: number): string {
  let text = '';
  for (const entry of entries) {
    if (!entry || entry.type !== 'event') continue;
    const event = entry.event;
    if (!event) continue;
    if (event.seq === seq) break;
    if (event.type === 'assistant/message') text = textOf(event.data?.message?.content);
  }
  return text;
}

function displayValue(value: unknown): string {
  return value === null || value === undefined || value === '' ? '—' : String(value);
}

const DIFF_FIELDS: readonly (keyof TaskRecord)[] = [
  'parentId', 'taskType', 'taskId', 'name', 'owner', 'coOwner', 'status',
  'plannedDate', 'actualDate', 'workload', 'progress', 'riskNext', 'deliverable',
  'taskTag', 'lastUpdated',
];

function describeChanges(row: PlanRow, t: Translate): Array<{ label: string; from: string; to: string }> {
  if (row.op === 'create') {
    const record = row.after[0];
    return [
      { label: t('columns.taskType'), from: '—', to: displayValue(record.taskType) },
      { label: t('columns.owner'), from: '—', to: displayValue(record.owner) },
      { label: t('columns.status'), from: '—', to: t(`status.${record.status}`) },
      { label: t('columns.plannedDate'), from: '—', to: displayValue(record.plannedDate) },
    ];
  }
  const out: Array<{ label: string; from: string; to: string }> = [];
  row.after.forEach((after, index) => {
    const before = row.before[index];
    const prefix = row.after.length > 1 ? `${after.taskId || after.id} · ` : '';
    for (const field of DIFF_FIELDS) {
      const from = before?.[field];
      const to = after[field];
      if (String(from ?? '') === String(to ?? '')) continue;
      out.push({
        label: prefix + t(`columns.${field}`),
        from: field === 'status' ? t(`status.${String(from ?? '')}`) : displayValue(from),
        to: field === 'status' ? t(`status.${String(to ?? '')}`) : displayValue(to),
      });
    }
  });
  return out;
}

/**
 * 主面板底部的台账对话助手：复用 DSH 会话，助手输出动作块后由用户确认再落库。
 */
export function LedgerChatPanel({ t, sessions }: Props) {
  const today = useToday();
  const records = useLiveQuery(() => db.tasks.toArray(), []) ?? [];

  const [entries, setEntries] = useState<any[]>([]);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState<{ key: string; error?: boolean } | null>(null);
  const [systemMessages, setSystemMessages] = useState<ChatMessage[]>([]);
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [collapsed, setCollapsed] = useState(() => readFlag(COLLAPSED_KEY));
  const [hintOpen, setHintOpen] = useState(() => !readFlag(HINT_KEY));

  const bindingRef = useRef<any>(null);
  const releaseRef = useRef<null | (() => void)>(null);
  const handledTurnRef = useRef(0);
  const sentRef = useRef(false);
  const aliveRef = useRef(true);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const recordsRef = useRef<TaskRecord[]>([]);
  recordsRef.current = records as TaskRecord[];
  const todayRef = useRef(today);
  todayRef.current = today;

  const appendSystem = useCallback((text: string, error?: boolean) => {
    setSystemMessages(prev => [...prev, { id: `s-${Date.now()}-${prev.length}`, role: 'system', text, error }]);
  }, []);

  const attach = useCallback(async (sessionId: string) => {
    if (!sessions?.retain) return null;
    const reference = sessions.retain(sessionId, { source: 'taskLedgerChat' });
    try {
      await reference.ready;
    } catch {
      try {
        reference.release();
      } catch {
        // 忽略释放失败。
      }
      return null;
    }
    if (!aliveRef.current) {
      try {
        reference.release();
      } catch {
        // 忽略释放失败。
      }
      return null;
    }

    releaseRef.current?.();
    bindingRef.current = reference.binding;
    const binding = reference.binding;
    const publishEntries = () => setEntries([...binding.eventSource.getSnapshot().entries]);
    const publishRunning = () => setRunning(Boolean(binding.session.getSnapshot().running));
    publishEntries();
    publishRunning();
    const offEntries = binding.eventSource.subscribe(publishEntries);
    const offSession = binding.session.subscribe(publishRunning);
    releaseRef.current = () => {
      offEntries();
      offSession();
      try {
        reference.release();
      } catch {
        // 忽略释放失败。
      }
    };
    return binding;
  }, [sessions]);

  const ensureBinding = useCallback(async () => {
    if (bindingRef.current) return bindingRef.current;
    let sessionId: string | null = null;
    try {
      sessionId = localStorage.getItem(SESSION_KEY);
    } catch {
      sessionId = null;
    }
    if (sessionId) {
      const binding = await attach(sessionId);
      if (binding) return binding;
      try {
        localStorage.removeItem(SESSION_KEY);
      } catch {
        // 忽略。
      }
    }
    if (!sessions?.create) return null;
    const created = await sessions.create({});
    try {
      localStorage.setItem(SESSION_KEY, created);
    } catch {
      // 忽略。
    }
    return attach(created);
  }, [attach, sessions]);

  const detach = useCallback(() => {
    releaseRef.current?.();
    releaseRef.current = null;
    bindingRef.current = null;
    setEntries([]);
    setRunning(false);
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      releaseRef.current?.();
      releaseRef.current = null;
      bindingRef.current = null;
    };
  }, []);

  // 一轮结束后解析最后一条助手消息的动作块。
  useEffect(() => {
    if (!sentRef.current) return;
    let lastEnd: any = null;
    for (const entry of entries) {
      if (entry?.type === 'event' && entry.event?.type === 'turn/end') lastEnd = entry;
    }
    if (!lastEnd) return;
    const seq = Number(lastEnd.event.seq);
    if (seq === handledTurnRef.current || running) return;
    handledTurnRef.current = seq;

    const text = lastAssistantTextBefore(entries, seq);
    if (!text) return;
    const parsed = parseActionBlock(text);
    if (parsed.error) {
      appendSystem(t(parsed.error), true);
      return;
    }
    if (parsed.actions.length === 0) return;
    setPlan(planActions(parsed.actions, recordsRef.current, todayRef.current));
  }, [entries, running, t, appendSystem]);

  const messages = useMemo(() => [...projectMessages(entries), ...systemMessages], [entries, systemMessages]);

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTop = body.scrollHeight;
  }, [messages.length, running]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    if (!sessions?.create) {
      setNotice({ key: 'chat.unavailable', error: true });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const binding = await ensureBinding();
      if (!binding) {
        setNotice({ key: 'chat.unavailable', error: true });
        return;
      }
      const derived = deriveAll(recordsRef.current, todayRef.current);
      const snapshot = buildLedgerSnapshot(derived);
      const prompt = buildChatPrompt(text, snapshot, todayRef.current);
      setInput('');
      const result = await binding.session.prompt([{ type: 'text', text: prompt }], 'queue');
      if (result && result.ok === false) {
        setNotice({ key: 'chat.sendFailed', error: true });
        setInput(text);
        return;
      }
      sentRef.current = true;
    } catch {
      setNotice({ key: 'chat.sendFailed', error: true });
      setInput(text);
    } finally {
      setBusy(false);
    }
  };

  const stop = () => {
    const binding = bindingRef.current;
    if (binding?.session?.cancel) void binding.session.cancel();
  };

  const newSession = () => {
    detach();
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // 忽略。
    }
    setSystemMessages([]);
    setPlan(null);
    setNotice(null);
    setInput('');
    handledTurnRef.current = 0;
    sentRef.current = false;
  };

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      writeFlag(COLLAPSED_KEY, next);
      return next;
    });
  };

  const dismissHint = () => {
    setHintOpen(false);
    writeFlag(HINT_KEY, true);
  };

  const confirmPlan = async () => {
    if (!plan) return;
    const result = await executePlan(plan);
    setPlan(null);
    if (result.ok) {
      appendSystem(t('chat.applied', { count: result.applied }));
    } else {
      appendSystem(t(result.messageKey ?? 'chat.rejected'), true);
    }
  };

  const issueCount = plan ? plan.rows.reduce((sum, row) => sum + row.issues.length, 0) : 0;

  const head = React.createElement('div', { className: 'tl-chat-head' },
    React.createElement('span', { className: 'tl-chat-title' }, t('chat.title')),
    running && React.createElement('span', { className: 'tl-chat-badge' }, t('chat.thinking')),
    React.createElement('span', { className: 'tl-grow' }),
    !collapsed && React.createElement('button', {
      className: 'tl-btn',
      onClick: newSession,
      disabled: busy || running,
    }, t('chat.newSession')),
    React.createElement('button', {
      className: 'tl-btn',
      onClick: toggleCollapsed,
    }, collapsed ? t('chat.expand') : t('chat.collapse')),
  );

  const body = collapsed ? null : React.createElement('div', { className: 'tl-chat-body', ref: bodyRef },
    hintOpen && React.createElement('div', { className: 'tl-chat-hint' },
      React.createElement('span', null, t('chat.privacyHint')),
      React.createElement('button', { className: 'tl-btn', onClick: dismissHint }, t('common.close')),
    ),
    notice && React.createElement('div', {
      className: 'tl-notice' + (notice.error ? ' tl-notice--error' : ''),
      onClick: () => setNotice(null),
    }, t(notice.key)),
    !sessions && React.createElement('div', { className: 'tl-notice tl-notice--error' }, t('chat.unavailable')),
    messages.length === 0 && React.createElement('div', { className: 'tl-chat-empty' }, t('chat.empty')),
    messages.map(message => React.createElement('div', {
      key: message.id,
      className: `tl-msg tl-msg--${message.role}` + (message.error ? ' tl-msg--error' : ''),
    }, message.text)),
    running && React.createElement('div', { className: 'tl-msg tl-msg--assistant tl-msg--pending' }, t('chat.thinking')),
  );

  const inputBar = collapsed ? null : React.createElement('div', { className: 'tl-chat-input' },
    React.createElement('textarea', {
      value: input,
      placeholder: t('chat.placeholder'),
      disabled: !sessions,
      onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setInput(event.target.value),
      onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          void send();
        }
      },
    }),
    running
      ? React.createElement('button', { className: 'tl-btn', onClick: stop }, t('chat.stop'))
      : React.createElement('button', {
        className: 'tl-btn tl-btn--primary',
        onClick: () => void send(),
        disabled: busy || !input.trim() || !sessions,
      }, t('chat.send')),
  );

  const planDialog = plan ? React.createElement('div', { className: 'tl-modal-overlay' },
    React.createElement('div', { className: 'tl-modal', style: { width: 'min(720px, 100%)' } },
      React.createElement('div', { className: 'tl-modal-head' },
        React.createElement('b', null, t('chat.confirmTitle')),
        React.createElement('span', { className: 'tl-grow' }),
        React.createElement('span', { className: 'tl-hint', style: { padding: 0 } },
          t('chat.actionCount', { count: plan.rows.length })),
      ),
      React.createElement('div', { className: 'tl-modal-body' },
        plan.rows.map(row => React.createElement('div', { key: row.index, className: 'tl-plan-row' },
          React.createElement('div', { className: 'tl-plan-head' },
            React.createElement('span', { className: 'tl-plan-badge' }, t(`chat.action.${row.op}`)),
            React.createElement('span', { className: 'tl-plan-target' }, row.labels.join(' / ') || '—'),
            row.op === 'delete' && row.deleteIds.length > row.ids.length &&
              React.createElement('span', { className: 'tl-cell--warn' },
                t('chat.descendants', { count: row.deleteIds.length - row.ids.length })),
          ),
          describeChanges(row, t).map((change, index) => React.createElement('div', {
            key: index,
            className: 'tl-plan-change',
          }, `${change.label}: ${change.from} → ${change.to}`)),
          row.issues.map((issue, index) => React.createElement('div', {
            key: `i-${index}`,
            className: 'tl-plan-issue',
          }, `${issue.field ? `[${t(`columns.${issue.field}`)}] ` : ''}${t(issue.messageKey, issue.params)}`)),
        )),
      ),
      React.createElement('div', { className: 'tl-modal-foot' },
        issueCount > 0 && React.createElement('span', { className: 'tl-cell--error' },
          t('chat.issueCount', { count: issueCount })),
        React.createElement('button', { className: 'tl-btn', onClick: () => setPlan(null) }, t('common.cancel')),
        React.createElement('button', {
          className: 'tl-btn tl-btn--primary',
          disabled: issueCount > 0,
          onClick: () => void confirmPlan(),
        }, t('chat.confirmApply')),
      ),
    ),
  ) : null;

  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: 'tl-chat' + (collapsed ? ' tl-chat--collapsed' : '') },
      head,
      body,
      inputBar,
    ),
    planDialog,
  );
}
