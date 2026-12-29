'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { CheckIcon } from '@phosphor-icons/react';
import { cx } from '@/lib/cx';

export const inputClass = (bad?: boolean) => cx(
  'min-h-12 w-full rounded-control border bg-raised px-3.5 text-base text-ink placeholder:text-soft/80',
  'transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-4',
  bad ? 'border-bad focus:ring-bad/20' : 'border-line-strong/70 hover:border-line-strong focus:border-link focus:ring-link/18',
);

export function Field({ label, hint, error, note, className, ...input }: { label: string; hint?: ReactNode; error?: string; note?: string } & ComponentProps<'input'>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}{note && <span className="font-normal text-soft"> ({note})</span>}</label>
      <input id={id} className={inputClass(!!error)} aria-invalid={!!error || undefined} aria-describedby={error || hint ? `${id}-hint` : undefined} {...input} />
      {(error || hint) && <p id={`${id}-hint`} className={cx('mt-1.5 text-sm', error ? 'text-bad' : 'text-soft')}>{error || hint}</p>}
    </div>
  );
}

export function Check({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className="group flex items-start gap-3 py-1.5">
      <span className="relative mt-0.5 grid size-5.5 shrink-0 place-items-center">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}
          className="peer size-full appearance-none rounded-[6px] border-[1.5px] border-line-strong bg-raised transition-colors checked:border-action checked:bg-action" />
        <CheckIcon weight="bold" aria-hidden className="pointer-events-none absolute size-3.5 scale-50 text-action-ink opacity-0 transition-[transform,opacity] duration-150 ease-settle peer-checked:scale-100 peer-checked:opacity-100" />
      </span>
      <span><span className="text-base">{label}</span>{hint && <span className="block text-sm text-soft">{hint}</span>}</span>
    </label>
  );
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      <div><p id={id} className="font-medium">{label}</p>{hint && <div className="text-sm text-soft">{hint}</div>}</div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx('relative h-7.5 w-13 shrink-0 rounded-full border-[1.5px] transition-colors duration-200 disabled:opacity-45', checked ? 'border-action bg-action' : 'border-line-strong bg-sunken')}>
        <span className={cx('absolute top-[3px] left-[3px] size-5 rounded-full transition-transform duration-250 ease-settle', checked ? 'translate-x-5.5 bg-action-ink' : 'bg-line-strong')} />
      </button>
    </div>
  );
}

/** A row of choices where exactly one is on. The marker slides to the new one. */
export function Segments<T extends string | number>({ label, options, value, onChange, className }: { label: string; options: { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void; className?: string }) {
  const at = options.findIndex((o) => o.value === value);
  const name = useId();
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className="sr-only">{label}</legend>
      <div className="relative grid rounded-control bg-sunken p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {at >= 0 && (
          <span aria-hidden className="absolute inset-y-1 left-1 rounded-[7px] bg-raised shadow-[0_1px_3px_rgb(0_0_0/.16)] transition-transform duration-300 ease-settle"
            style={{ width: `calc((100% - .5rem) / ${options.length})`, transform: `translateX(${at * 100}%)` }} />
        )}
        {options.map((o) => (
          <label key={o.value} className={cx('relative flex min-h-10 items-center justify-center gap-1.5 rounded-[7px] px-2 text-center text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-link', o.value === value ? 'text-ink' : 'text-soft hover:text-ink')}>
            <input type="radio" name={name} className="sr-only" checked={o.value === value} onChange={() => onChange(o.value)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
