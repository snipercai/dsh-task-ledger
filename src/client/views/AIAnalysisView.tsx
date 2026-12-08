import React, { useMemo, useState } from 'react';
import { buildDefaultPrompt, buildStatsJson } from '../ai';
import { deriveAll } from '../compute';
import { db } from '../db';
import { useLiveQuery, useToday } from '../hooks';
import { tr, type Translate } from '../i18n';

export interface AiServices {
  sessions?: any;
  uiWorkspace?: any;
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

interface Props { t: Translate; aiServices?: AiServices }

export function AIAnalysisView(props: Props) {
  const { t, aiServices } = props;
  const today = useToday();
  const records = useLiveQuery(() => db.tasks.toArray(), []) ?? [];
  const derived = useMemo(() => deriveAll(records, today), [records, today]);

  const [statsText, setStatsText] = useState<string>('');
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const generate = () => {
    if (derived.length === 0) {
      setNotice({ text: tr('ai.noData'), error: true });
      return;
    }
    const json = JSON.stringify(buildStatsJson(derived, today), null, 2);
    setStatsText(json);
  };

  const writeClipboard = async (json: string, prompt: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(json + '\n\n' + prompt);
      return true;
    } catch {
      return false;
    }
  };

  const copy = async () => {
    const json = statsText || JSON.stringify(buildStatsJson(derived, today), null, 2);
    const ok = await writeClipboard(json, buildDefaultPrompt());
    setNotice(ok ? { text: tr('ai.copied') } : { text: tr('ai.copyFailed'), error: true });
  };

  const discuss = async () => {
    const json = statsText || JSON.stringify(buildStatsJson(derived, today), null, 2);
    const ok = await writeClipboard(json, buildDefaultPrompt());
    // 打开会话 + 复制 + 提示手动粘贴；sessions/uiWorkspace 不可用时仅复制。
    if (typeof aiServices?.uiWorkspace?.startSession === 'function') {
      aiServices.uiWorkspace.startSession(undefined);
    }
    setNotice(ok ? { text: tr('ai.copied') } : { text: tr('ai.copyFailed'), error: true });
  };

  return React.createElement('div', { className: 'tl-root', style: { overflow: 'auto' } },
    React.createElement('div', { className: 'tl-toolbar' },
      React.createElement('button', { className: 'tl-btn', onClick: generate }, t('ai.generate')),
      React.createElement('button', { className: 'tl-btn', disabled: derived.length === 0, onClick: copy }, t('ai.copy')),
      React.createElement('button', { className: 'tl-btn tl-btn--primary', disabled: derived.length === 0, onClick: discuss }, t('ai.discuss')),
    ),
    notice && React.createElement('div', { className: 'tl-notice', style: { margin: '8px 12px 0' }, onClick: () => setNotice(null) }, notice.text),
    React.createElement('div', { className: 'tl-section' },
      React.createElement('h3', null, t('ai.title')),
      React.createElement('p', { className: 'tl-hint' }, t('ai.promptDefault')),
      statsText && React.createElement('pre', { className: 'tl-pre' }, statsText),
    ),
  );
}
