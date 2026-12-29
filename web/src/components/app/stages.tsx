'use client';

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

/** The run as five sections of line. A section fills once the run has left it, and the one it is in is lit. */
export function StageTracker({ run, deep }: { run: Run; deep?: boolean }) {
  const { t } = useT();
  const at = stageOf(run);
  const live = run.status === 'armed' || run.status === 'watching';
  return (
    <ol className="grid grid-cols-5 gap-1.5">
      {t.booking.stages.map((name, i) => (
        <li key={name} aria-current={i === at ? 'step' : undefined} className="min-w-0">
          <span aria-hidden className={cx('relative block h-2 overflow-hidden rounded-[2px] transition-colors duration-500', i < at ? (deep ? 'bg-white' : 'bg-brand') : i === at ? 'bg-signal' : deep ? 'bg-deep-line' : 'bg-line')}>
            {/* Says that it is still working. It claims no progress, because none is known. */}
            {i === at && live && <i className="absolute inset-y-0 left-0 w-1/3 animate-[sweep_1.8s_linear_infinite] bg-white/60" />}
          </span>
          <span className={cx('mt-2 flex items-center gap-1 text-xs leading-snug sm:text-sm', i === at ? 'font-semibold' : deep ? 'text-deep-soft' : 'text-soft')}>{i < at && <CheckIcon size={13} weight="bold" aria-hidden className="shrink-0 max-sm:hidden" />}<span className="min-w-0 [overflow-wrap:anywhere]">{name}</span></span>
        </li>
      ))}
    </ol>
  );
}
