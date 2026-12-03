import { installI18n, I18N_NS, tr } from './i18n';
import { installLogger, log } from './logger';
import { PanelIcon } from './PanelIcon';
import { WorkbenchRoot } from './views/WorkbenchRoot';

/** 硬依赖：slots/layout/sessions；locale 与 uiWorkspace 走动态获取。 */
export const inject = ['slots', 'layout', 'sessions'];

export function apply(ctx: any): void {
  // 最先安装日志器：全局捕获 window error / unhandledrejection / console，便于排查白屏。
  installLogger();
  log('info', 'apply', 'task-ledger client applying');
  // 第一件事：注册词典、绑定 t（locale 缺失时保持中文兜底）。
  installI18n(ctx);
  // uiWorkspace 可选：AI 分析“在会话中讨论”用到，缺失时仅复制。
  const uiWorkspace = ctx.get?.('uiWorkspace');

  ctx.effect(() => {
    const disposeSidebar = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id: 'task-ledger',
      order: 20,
      label: () => tr('panel.title'),
      locale: I18N_NS,
    }, PanelIcon));

    const disposeMain = ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main',
      key: 'task-ledger',
      locale: I18N_NS,
      inject: () => ({ aiServices: { sessions: ctx.sessions, uiWorkspace } }),
    }, WorkbenchRoot));

    return () => {
      disposeSidebar();
      disposeMain();
    };
  }, 'task-ledger: slots');
}
