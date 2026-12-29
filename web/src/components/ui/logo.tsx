import { cx } from '@/lib/cx';

/** A seat seen from the side, whose base runs on as a rail. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#f6c61e" />
      <path d="M10.2 6.5v10.2a2.6 2.6 0 0 0 2.6 2.6h8.4" fill="none" stroke="#1c190c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.5 25.5h23" stroke="#1c190c" strokeWidth="2.4" strokeLinecap="round" /><path d="M10 21.5v4M21 21.5v4" stroke="#1c190c" strokeWidth="2.2" />
    </svg>
  );
}
export function Logo({ name, className, narrow }: { name: string; className?: string; narrow?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5 text-base font-semibold tracking-tight', className)}>
      <Mark className="size-8 shrink-0" /><span className={cx('whitespace-nowrap', narrow && 'sr-only')}>{name}</span>
    </span>
  );
}
