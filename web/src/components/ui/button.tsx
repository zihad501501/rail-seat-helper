import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';

type Look = 'action' | 'board' | 'quiet' | 'plain' | 'danger' | 'coach';
type Size = 'sm' | 'md' | 'lg';

const LOOKS: Record<Look, string> = {
  action: 'bg-action text-action-ink hover:bg-action-hover',
  board: 'bg-board text-board-ink hover:brightness-105',
  quiet: 'border border-line-strong/60 bg-raised text-ink hover:border-line-strong hover:bg-sunken',
  plain: 'text-link hover:bg-tint hover:text-tint-ink',
  danger: 'bg-bad text-surface hover:brightness-110',
  coach: 'border border-coach-soft/40 text-coach-ink hover:border-coach-soft hover:bg-white/8',
};
const SIZES: Record<Size, string> = { sm: 'min-h-9 px-3 text-sm', md: 'min-h-11 px-4.5 text-sm', lg: 'min-h-13 px-6 text-base' };

export const buttonClass = (look: Look = 'action', size: Size = 'md', extra?: string) => cx(
  'inline-flex items-center justify-center gap-2 rounded-control text-center font-medium select-none',
  'transition-[background-color,border-color,transform,filter] duration-150 active:scale-[.975] active:duration-75',
  'disabled:pointer-events-none disabled:opacity-45', LOOKS[look], SIZES[size], extra,
);

interface Shared { look?: Look; size?: Size; icon?: ReactNode }

export function Button({ look, size, icon, className, children, type = 'button', ...rest }: Shared & ComponentProps<'button'>) {
  return <button type={type} className={buttonClass(look, size, className)} {...rest}>{icon}{children}</button>;
}
export function ButtonLink({ look, size, icon, className, children, ...rest }: Shared & ComponentProps<typeof Link>) {
  return <Link className={buttonClass(look, size, className)} {...rest}>{icon}{children}</Link>;
}
export function IconButton({ label, className, children, ...rest }: { label: string } & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cx('grid size-11 shrink-0 place-items-center rounded-control transition-[background-color,transform] duration-150 hover:bg-sunken active:scale-92', className)} {...rest}>
      {children}
    </button>
  );
}
