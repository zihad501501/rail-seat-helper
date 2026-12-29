import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from '@/lib/cx';

type Look = 'primary' | 'quiet' | 'plain' | 'danger' | 'light' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

const LOOKS: Record<Look, string> = {
  primary: 'bg-brand text-brand-ink shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_1px_2px_rgb(15_21_49/.2)] hover:bg-brand-hover',
  quiet: 'border bg-raised text-ink shadow-lift hover:border-line-strong',
  plain: 'text-link hover:bg-tint',
  danger: 'bg-bad text-surface hover:brightness-110',
  // For navy panels.
  light: 'bg-white text-[#0f1531] hover:bg-[#dfe5ff]',
  ghost: 'border border-deep-line text-deep-ink hover:border-deep-soft hover:bg-white/6',
};
const SIZES: Record<Size, string> = { sm: 'min-h-9 px-3 text-sm', md: 'min-h-10.5 px-4 text-sm', lg: 'min-h-12 px-5.5 text-base' };

export const buttonClass = (look: Look = 'primary', size: Size = 'md', extra?: string) => cx(
  'inline-flex items-center justify-center gap-2 rounded-control text-center font-medium select-none',
  'transition-[background-color,border-color,transform,filter] duration-150 active:translate-y-px',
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
      className={cx('grid size-10 shrink-0 place-items-center rounded-control text-soft transition-colors duration-150 hover:bg-sunken hover:text-ink', className)} {...rest}>
      {children}
    </button>
  );
}
