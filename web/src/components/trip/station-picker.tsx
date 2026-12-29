'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPinIcon, XIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { searchStations, stationBn, stationEn, stationName } from '@/lib/railway';
import { inputClass } from '../ui/field';

/** A text box that finds a station in either language. Follows the standard combobox keys. */
export function StationPicker({ label, value, onChange, among, className }: { label: string; value: string; onChange: (station: string) => void; among?: string[]; className?: string }) {
  const { t, locale } = useT();
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const found = useMemo(() => (open ? searchStations(typed ?? '', among) : []), [open, typed, among]);
  const text = typed ?? (value ? stationName(locale, value) : '');

  useEffect(() => {
    const ul = list.current;
    const li = ul?.children[at] as HTMLElement | undefined;
    if (ul && li) {
      if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop;
      else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight;
    }
  }, [at, open]);

  const show = () => { if (!open) { setOpen(true); setAt(0); } };
  const close = () => { setOpen(false); setTyped(null); };
  const pick = (station: string) => { onChange(station); close(); };

  return (
    <div className={cx('relative', className)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <MapPinIcon size={18} aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-soft" />
        <input ref={input} id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && found[at] ? `${id}-${at}` : undefined}
          autoComplete="off" spellCheck={false} placeholder={t.trip.stationHint} value={text} className={cx(inputClass(), 'pr-10 pl-10')}
          onFocus={(e) => e.target.select()} onClick={show}
          onChange={(e) => { setTyped(e.target.value); setOpen(true); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) show(); else setAt((i) => Math.min(found.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))));
            } else if (e.key === 'Enter' && open) { e.preventDefault(); if (found[at]) pick(found[at]); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); close(); }
          }} />
        {value && typed === null && (
          <button type="button" aria-label={`${t.trip.clearStation}: ${label}`} onClick={() => { onChange(''); input.current?.focus(); }} className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-control text-soft hover:text-ink"><XIcon size={16} /></button>
        )}
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-[12px] border bg-raised text-ink shadow-high">
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="thin-scroll relative max-h-72 overflow-y-auto p-1.5">
            {found.map((s, i) => (
              <li key={s} id={`${id}-${i}`} role="option" aria-selected={s === value} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} onMouseMove={() => { if (i !== at) setAt(i); }}
                className={cx('flex min-h-11 cursor-pointer items-baseline justify-between gap-3 rounded-[8px] px-3 py-2.5', i === at && 'bg-tint text-tint-ink')}>
                <span className={cx(s === value && 'font-semibold')}>{stationName(locale, s)}</span>
                <span lang={locale === 'bn' ? 'en' : 'bn'} className="text-sm opacity-75">{locale === 'bn' ? stationEn(s) : stationBn(s)}</span>
              </li>
            ))}
          </ul>
          {!found.length && <p className="px-4 pt-1 pb-4 text-sm text-soft">{fmt(t.trip.noStation, { text })}</p>}
        </div>
      )}
      <span role="status" className="sr-only">{open && !found.length ? fmt(t.trip.noStation, { text }) : ''}</span>
    </div>
  );
}
