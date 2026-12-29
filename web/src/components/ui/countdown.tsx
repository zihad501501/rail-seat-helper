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
    <div role="timer" aria-label={spoken} className={cx('flex font-semibold transition-opacity', now === null && 'opacity-0', className)}>
      {units.map((u) => (
        <span key={u} className="flex flex-col pr-[.42em] last:pr-0">
          <Rolling text={show(left[u], u === 'days' ? 1 : 2)} />
          {labels && <span aria-hidden className="text-xs font-normal tracking-normal opacity-75">{LABELS[locale][u][left[u] === 1 ? 0 : 1]}</span>}
        </span>
      ))}
    </div>
  );
}
