'use client';

import { motion } from 'motion/react';
import { CheckIcon } from '@phosphor-icons/react';
import type { Run } from '@/engine/types';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';

/** Which stop the run has reached. Only what the booking tool reports moves it on. */
export function stageOf(run: Run): number {
  if (run.status === 'held') return 4;
  if (run.status === 'watching') return /^(Opening \S+ on|Opening seat layout|Selecting|Holding)/.test(run.message ?? '') ? 3 : 2;
  return run.status === 'armed' ? 1 : 0;
}

export function StageTracker({ run }: { run: Run }) {
  const { t } = useT();
  const at = stageOf(run);
  const live = run.status === 'armed' || run.status === 'watching';
  const last = t.booking.stages.length - 1;
  return (
    <ol className="relative grid grid-cols-5">
      <span aria-hidden className="absolute top-[9px] right-[10%] left-[10%] h-1 overflow-hidden rounded-full bg-line">
        <motion.span className="absolute inset-0 origin-left bg-link" initial={false} animate={{ scaleX: at / last }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} />
      </span>
      {t.booking.stages.map((name, i) => (
        <li key={name} aria-current={i === at ? 'step' : undefined} className="relative flex flex-col items-center gap-2 px-0.5 text-center">
          <span className={cx('relative grid size-[22px] place-items-center rounded-full border-4 transition-colors duration-500', i < at ? 'border-link bg-link text-surface' : i === at ? 'border-link bg-board' : 'border-line bg-canvas')}>
            {i < at && <CheckIcon size={11} weight="bold" aria-hidden />}
            {i === at && live && <span aria-hidden className="absolute -inset-1 animate-ping rounded-full border-2 border-link opacity-50" />}
          </span>
          <span className={cx('text-xs sm:text-sm', i === at ? 'font-semibold' : 'text-soft')}>{name}</span>
        </li>
      ))}
    </ol>
  );
}
