import { create } from 'zustand';

export type Tone = 'info' | 'good' | 'warn' | 'bad';
export interface Toast { id: string; tone: Tone; title: string; body?: string; action?: { label: string; run: () => void }; sticky?: boolean }

interface ToastStore { toasts: Toast[]; show(toast: Omit<Toast, 'id'>): void; dismiss(id: string): void }

export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  show: (toast) => set((s) => ({ toasts: [...s.toasts, { ...toast, id: crypto.randomUUID() }].slice(-4) })),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
