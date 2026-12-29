'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BellRingingIcon, CheckCircleIcon, InfoIcon, WarningIcon, XIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { useToasts, type Toast, type Tone } from '@/store/toasts';
import { cx } from '@/lib/cx';
import { IconButton } from '../ui/button';

const LOOK: Record<Tone, [typeof InfoIcon, string]> = {
  info: [InfoIcon, '#8ca4ff'], good: [CheckCircleIcon, '#6fd6ab'], warn: [WarningIcon, '#f2c46b'], bad: [BellRingingIcon, '#ff7452'],
};

export function Toaster() {
  const { t } = useT();
  const toasts = useToasts((s) => s.toasts);
  return (
    <section aria-label={t.notifications.region} aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-start gap-2 sm:right-auto sm:left-6 sm:w-100 lg:bottom-6">
      <AnimatePresence mode="popLayout">{toasts.map((toast) => <Item key={toast.id} toast={toast} />)}</AnimatePresence>
    </section>
  );
}

function Item({ toast }: { toast: Toast }) {
  const { t } = useT();
  const dismiss = useToasts((s) => s.dismiss);
  const [Icon, colour] = LOOK[toast.tone];
  useEffect(() => {
    if (toast.sticky) return;
    const timer = setTimeout(() => dismiss(toast.id), toast.action ? 8000 : 5000);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);
  return (
    <motion.div layout role={toast.tone === 'bad' ? 'alert' : undefined} className="pointer-events-auto flex w-full items-start gap-3 on-deep rounded-panel bg-[#0f1531] py-1 pr-1 pl-4 text-white shadow-high ring-1 ring-white/12"
      initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, transition: { duration: 0.14 } }}>
      <Icon size={20} weight="fill" color={colour} aria-hidden className="mt-3 shrink-0" />
      <div className="min-w-0 grow py-2">
        <p className="text-sm font-medium">{toast.title}</p>
        {toast.body && <p className="text-sm text-[#c3cbe8]">{toast.body}</p>}
        {toast.action && <button type="button" className={cx('mt-1 min-h-8 text-sm font-medium text-[#a5b7ff] underline underline-offset-4')} onClick={() => { toast.action!.run(); dismiss(toast.id); }}>{toast.action.label}</button>}
      </div>
      <IconButton label={t.common.close} className="text-[#c3cbe8] hover:bg-white/10 hover:text-white" onClick={() => dismiss(toast.id)}><XIcon size={16} /></IconButton>
    </motion.div>
  );
}
