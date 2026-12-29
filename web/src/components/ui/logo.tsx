import { cx } from '@/lib/cx';

/** A pilot's heading arrow, with the sleepers of a railway track cut through it. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#2142d6" />
      <path d="M16 4.2 26.6 27 16 22 5.4 27z" fill="#fff" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M14.4 12.5h3.2M13.3 16.2h5.4M12.1 19.9h7.8" stroke="#2142d6" strokeWidth="1.7" />
    </svg>
  );
}
export function Logo({ name, className, hideName }: { name: string; className?: string; hideName?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <Mark className="size-7.5 shrink-0" /><span className={cx('display text-lg whitespace-nowrap', hideName)}>{name}</span>
    </span>
  );
}
