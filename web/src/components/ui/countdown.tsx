'use client';

import { useT } from '@/i18n/context';
import { splitDuration } from '@/lib/time';
import { bnDigits } from '@/data/trains-bn';
import { useNow } from '@/lib/hooks';
import { cx } from '@/lib/cx';
import { Rolling } from './bits';

const LABELS = {
  en: { days: ['day', 'days'], hours: ['hour', 'hours'], minutes: ['minute', 'minutes'], seconds: ['second', 'seconds'] },
  bn: { days: ['দিন', 'দিন'], hours: ['ঘণ্টা', 'ঘণ্টা'], minutes: ['মিনিট', 'মিনিট'], seconds: ['সেকেন্ড', 'সেকেন্ড'] },
};

/** Time left until `at`. `offset` corrects this device's clock to the railway's. */
export function Countdown({ at, offset = 0, className, labels = true }: { at: number; offset?: number; className?: string; labels?: boolean }) {
  const { locale } = useT();
  const now = useNow(1000);
  const left = splitDuration(now === null ? 0 : at - now - offset);
  const units = (['days', 'hours', 'minutes', 'seconds'] as const).filter((u) => u !== 'days' || left.days > 0);
  const show = (n: number, wide: number) => { const s = String(n).padStart(wide, '0'); return locale === 'bn' ? bnDigits(s) : s; };
  const spoken = units.filter((u) => u !== 'seconds').map((u) => `${show(left[u], 1)} ${LABELS[locale][u][left[u] === 1 ? 0 : 1]}`).join(' ');
  return (
    <div role="timer" aria-label={spoken} className={cx('inline-flex items-start font-semibold transition-opacity', now === null && 'opacity-0', className)}>
      {units.map((u, i) => (
        <span key={u} className="flex items-start">
          {i > 0 && <span aria-hidden className="figure px-[.14em] leading-[1.1] opacity-35">:</span>}
          <span className="flex flex-col items-center"><Rolling text={show(left[u], u === 'days' ? 1 : 2)} />
            {labels && <span aria-hidden className="mt-1 text-xs font-normal opacity-70">{LABELS[locale][u][left[u] === 1 ? 0 : 1]}</span>}</span>
        </span>
      ))}
    </div>
  );
}
