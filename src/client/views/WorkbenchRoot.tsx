import React, { useState } from 'react';
import { CSS } from '../styles';
import type { Translate } from '../i18n';
import type { AiServices } from './AIAnalysisView';
import { TaskLedgerView } from './TaskLedgerView';
import { WeeklyUpdateView } from './WeeklyUpdateView';
import { DashboardView } from './DashboardView';
import { AIAnalysisView } from './AIAnalysisView';
import { ErrorBoundary } from './ErrorBoundary';
import { LedgerChatPanel } from './LedgerChatPanel';

interface Props {
  t: Translate;
  aiServices?: AiServices;
}

type TabKey = 'ledger' | 'weekly' | 'dashboard' | 'ai';

export function WorkbenchRoot(props: Props) {
  const { t, aiServices } = props;
  const [tab, setTab] = useState<TabKey>('ledger');

  const tabs: Array<[TabKey, string]> = [
    ['ledger', 'tabs.ledger'],
    ['weekly', 'tabs.weekly'],
    ['dashboard', 'tabs.dashboard'],
    ['ai', 'tabs.ai'],
  ];

  const view = tab === 'ledger' ? React.createElement(TaskLedgerView, { t })
    : tab === 'weekly' ? React.createElement(WeeklyUpdateView, { t })
    : tab === 'dashboard' ? React.createElement(DashboardView, { t })
    : React.createElement(AIAnalysisView, { t, aiServices });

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
