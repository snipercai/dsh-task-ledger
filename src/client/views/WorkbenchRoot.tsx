import React, { useState } from 'react';
import { CSS } from '../styles';
import type { Translate } from '../i18n';
import { TaskLedgerView } from './TaskLedgerView';
import { ReminderView } from './ReminderView';
import { DashboardView } from './DashboardView';
import { SyncView } from './SyncView';
import { ErrorBoundary } from './ErrorBoundary';
import { LedgerChatPanel } from './LedgerChatPanel';
import { ReminderBar } from './ReminderBar';

interface AiServices {
  sessions?: any;
  speech?: {
    get: () => any;
    getReadiness: () => { catalog: any; connected: boolean; error: string | null };
    transcribe: (
      payload: { audioBase64: string; providerId?: string; language?: string },
      signal: AbortSignal,
    ) => Promise<string>;
    subscribe: (listener: () => void) => () => void;
  };
  skills?: {
    list: (sessionId: string, signal?: AbortSignal) => Promise<Array<{
      name: string;
      description?: string;
      modelInvocable?: boolean;
    }>>;
  };
  sessionHome?: (
    title: string,
    options?: { pick?: boolean },
  ) => Promise<{ workspaceId?: string; cwd?: string } | null>;
  fileUpload?: any;
  modelDirectories?: any;
}

interface Props {
  t: Translate;
  aiServices?: AiServices;
}

type TabKey = 'ledger' | 'reminder' | 'sync' | 'dashboard';

export function WorkbenchRoot(props: Props) {
  const { t, aiServices } = props;
  const [tab, setTab] = useState<TabKey>('ledger');

  const tabs: Array<[TabKey, string]> = [
    ['ledger', 'tabs.ledger'],
    ['reminder', 'tabs.reminder'],
    ['sync', 'tabs.sync'],
    ['dashboard', 'tabs.dashboard'],
  ];

  const view = tab === 'ledger' ? React.createElement(TaskLedgerView, { t })
    : tab === 'reminder' ? React.createElement(ReminderView, { t })
    : tab === 'sync' ? React.createElement(SyncView, { t })
    : React.createElement(DashboardView, { t });

  return React.createElement('div', { className: 'tl-root' },
    React.createElement('style', null, CSS),
    React.createElement(ReminderBar, { t }),
    React.createElement('div', { className: 'tl-tabs' },
      tabs.map(([key, label]) => React.createElement('button', {
        key,
        className: 'tl-tab' + (tab === key ? ' tl-tab--active' : ''),
        onClick: () => setTab(key),
      }, t(label)))),
    React.createElement('div', { className: 'tl-viewport' },
      // 渲染崩溃时用边界兜底，避免整块白屏；标签栏保持可用。
      React.createElement(ErrorBoundary, null, view),
    ),
    React.createElement(ErrorBoundary, null,
      React.createElement(LedgerChatPanel, {
        t,
        sessions: aiServices?.sessions,
        fileUpload: aiServices?.fileUpload,
        modelDirectories: aiServices?.modelDirectories,
        speech: aiServices?.speech,
        skills: aiServices?.skills,
        sessionHome: aiServices?.sessionHome,
      }),
    ),
  );
}
