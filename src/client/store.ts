import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface TablePrefsState {
  columnSizing: Record<string, number>;
  columnVisibility: Record<string, boolean>;
  setColumnSizing: (sizing: Record<string, number> | ((prev: Record<string, number>) => Record<string, number>)) => void;
  setColumnVisibility: (visibility: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)) => void;
  reset: () => void;
}

/** 兼容 TanStack 的函数式 Updater。 */
function asUpdater<T>(value: T | ((prev: T) => T), prev: T): T {
  return typeof value === 'function' ? (value as (p: T) => T)(prev) : value;
}

/**
 * 列宽 / 显隐偏好，persist 到 localStorage，不进 Dexie、不影响导出。
 */
export const useTablePrefs = create<TablePrefsState>()(
  persist(
    set => ({
      columnSizing: {},
      columnVisibility: {},
      setColumnSizing: columnSizing => set(s => ({ columnSizing: asUpdater(columnSizing, s.columnSizing) })),
      setColumnVisibility: columnVisibility => set(s => ({ columnVisibility: asUpdater(columnVisibility, s.columnVisibility) })),
      reset: () => set({ columnSizing: {}, columnVisibility: {} }),
    }),
    {
      name: 'dsh-task-ledger:table-prefs',
      storage: createJSONStorage(() => localStorage),
      partialize: s => ({ columnSizing: s.columnSizing, columnVisibility: s.columnVisibility }),
    },
  ),
);
