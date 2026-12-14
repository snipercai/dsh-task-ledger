import React, { useState } from 'react';
import { CSS } from '../styles';
import type { Translate } from '../i18n';
import type { AiServices } from './AIAnalysisView';
import { TaskLedgerView } from './TaskLedgerView';
import { ReminderView } from './ReminderView';
import { DashboardView } from './DashboardView';
import { AIAnalysisView } from './AIAnalysisView';
import { SyncView } from './SyncView';
import { ErrorBoundary } from './ErrorBoundary';
import { LedgerChatPanel } from './LedgerChatPanel';

interface Props {
  t: Translate;
  aiServices?: AiServices;
}

type TabKey = 'ledger' | 'reminder' | 'dashboard' | 'ai' | 'sync';

export function WorkbenchRoot(props: Props) {
  const { t, aiServices } = props;
  const [tab, setTab] = useState<TabKey>('ledger');

  const tabs: Array<[TabKey, string]> = [
    ['ledger', 'tabs.ledger'],
    ['reminder', 'tabs.reminder'],
    ['dashboard', 'tabs.dashboard'],
    ['ai', 'tabs.ai'],
    ['sync', 'tabs.sync'],
  ];

  const view = tab === 'ledger' ? React.createElement(TaskLedgerView, { t })
    : tab === 'reminder' ? React.createElement(ReminderView, { t })
    : tab === 'dashboard' ? React.createElement(DashboardView, { t })
    : tab === 'ai' ? React.createElement(AIAnalysisView, { t, aiServices })
    : React.createElement(SyncView, { t });

  return React.createElement('div', { className: 'tl-root' },
    React.createElement('style', null, CSS),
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
