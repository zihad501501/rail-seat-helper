'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BellRingingIcon, CheckCircleIcon, InfoIcon, WarningIcon, XIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { useToasts, type Toast, type Tone } from '@/store/toasts';
import { cx } from '@/lib/cx';
import { IconButton } from '../ui/button';

const LOOK: Record<Tone, [typeof InfoIcon, string]> = {
  info: [InfoIcon, 'text-link'], good: [CheckCircleIcon, 'text-good'], warn: [WarningIcon, 'text-warn'], bad: [BellRingingIcon, 'text-bad'],
};

export function Toaster() {
  const { t } = useT();
  const toasts = useToasts((s) => s.toasts);
  return (
    <section aria-label={t.notifications.region} aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2.5 sm:left-auto sm:w-96 lg:bottom-5 lg:right-5">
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
    <motion.div layout role={toast.tone === 'bad' ? 'alert' : undefined} className="pointer-events-auto flex w-full items-start gap-3 rounded-[12px] border bg-raised py-2 pr-1.5 pl-4 shadow-high"
      initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.16 } }}>
      <motion.span initial={{ rotate: -18, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14, delay: 0.08 }} className="mt-2.5 shrink-0"><Icon size={20} weight="fill" className={colour} aria-hidden /></motion.span>
      <div className="min-w-0 grow py-2">
        <p className="text-sm font-medium">{toast.title}</p>
        {toast.body && <p className="text-sm text-soft">{toast.body}</p>}
        {toast.action && <button type="button" className={cx('mt-1 min-h-8 text-sm font-medium text-link underline underline-offset-4')} onClick={() => { toast.action!.run(); dismiss(toast.id); }}>{toast.action.label}</button>}
      </div>
      <IconButton label={t.common.close} onClick={() => dismiss(toast.id)}><XIcon size={16} /></IconButton>
    </motion.div>
  );
}
