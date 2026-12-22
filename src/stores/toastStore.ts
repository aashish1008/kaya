import { create } from 'zustand';

export type ToastMsg = { id: number; text: string; undo?: () => Promise<void> };

type ToastState = {
  toast: ToastMsg | null;
  show: (text: string, undo?: () => Promise<void>) => void;
  clear: (id: number) => void;
};

let next = 1;

/** UI-only: the one toast shown above the tab bar (e.g. "Added to Dinner · +305 kcal · Undo"). */
export const useToastStore = create<ToastState>()((set) => ({
  toast: null,
  show: (text, undo) => set({ toast: { id: next++, text, ...(undo ? { undo } : {}) } }),
  clear: (id) => set((s) => (s.toast?.id === id ? { toast: null } : s)),
}));
