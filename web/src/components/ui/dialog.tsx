'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { XIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { IconButton } from './button';

/** The browser's own modal dialog, for its focus handling, with a sheet on phones and a panel on wider screens. */
export function Dialog({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  return <AnimatePresence>{open && <Panel onClose={onClose} title={title} footer={footer}>{children}</Panel>}</AnimatePresence>;
}

function Panel({ onClose, title, children, footer }: { onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const from = document.activeElement as HTMLElement | null;
    dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; dialog.close(); from?.focus?.(); };
  }, []);
  return (
    <motion.dialog ref={ref} aria-labelledby="dialog-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 m-0 grid size-full max-h-none max-w-none items-end bg-transparent text-ink backdrop:bg-transparent sm:place-items-center sm:p-6"
      initial={{ backgroundColor: 'rgb(6 14 11 / 0)' }} animate={{ backgroundColor: 'rgb(6 14 11 / .55)' }} exit={{ backgroundColor: 'rgb(6 14 11 / 0)' }} transition={{ duration: 0.2 }}>
      <motion.div className="flex max-h-[92dvh] w-full flex-col rounded-t-surface bg-surface shadow-high sm:max-w-lg sm:rounded-surface"
        initial={{ y: 48, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 28, opacity: 0, transition: { duration: 0.14 } }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}>
        <header className="flex items-start justify-between gap-4 px-6 pt-5 pb-2">
          <h2 id="dialog-title" className="pt-1.5 text-xl">{title}</h2>
          <IconButton label={t.common.close} onClick={onClose} className="-mr-3"><XIcon size={20} /></IconButton>
        </header>
        <div className="overflow-y-auto px-6 pb-6">{children}</div>
        {footer && <footer className="flex flex-col-reverse gap-2.5 border-t px-6 py-4 sm:flex-row sm:justify-end">{footer}</footer>}
      </motion.div>
    </motion.dialog>
  );
}
