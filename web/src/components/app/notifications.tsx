'use client';

import { useEffect } from 'react';
import { SeatCore } from '@/engine/vendor/core';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { useLoaded } from '@/lib/hooks';
import { noteText } from '@/lib/notes';
import { dateLong, moment, timeOf } from '@/lib/time';
import { useApp, type Note } from '@/store/app';
import { Empty, Lamp, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { Button } from '../ui/button';

/** `full` is one line of the inbox. Without it, a short line for the overview. */
export function NoteLine({ note, full }: { note: Note; full?: boolean }) {
  const { t, locale } = useT();
  const { title, body, tone } = noteText(t, locale, note);
  const time = <time dateTime={new Date(note.at).toISOString()} className={cx('text-sm text-soft', full && 'figure sm:text-right')}>{full ? timeOf(locale, note.at) : moment(locale, note.at)}</time>;
  if (!full) return <li className="flex items-baseline justify-between gap-5 py-2 text-sm"><span className="flex min-w-0 items-baseline gap-3"><Lamp tone={tone} className="-translate-y-px" /><span className="min-w-0">{title}</span></span><span className="shrink-0">{time}</span></li>;
  return (
    <li className={cx('grid gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-[5.5rem_1fr_auto]', !note.read && 'bg-tint/50 shadow-[inset_3px_0_0_var(--brand)]')}>
      {time}
      <div className="flex min-w-0 gap-3"><Lamp tone={tone} className="mt-2" /><div><p className="font-medium">{title}</p>{body && <p className="max-w-[70ch] text-sm text-soft">{body}</p>}</div></div>
      {note.source === 'simulated' && <span><SourceTag kind="simulated" /></span>}
    </li>
  );
}

export function NotificationsPage() {
  const { t, locale } = useT();
  const loaded = useLoaded();
  const { notes, readNotes, clearNotes } = useApp();
  // Seeing the list is reading it.
  useEffect(() => { if (loaded) return () => readNotes(); }, [loaded, readNotes]);
  if (!loaded) return <PageSkeleton />;
  const days = notes.reduce((m, n) => { const d = SeatCore.bdDate(n.at); return m.set(d, [...(m.get(d) ?? []), n]); }, new Map<string, Note[]>());
  return (
    <>
      <PageHead title={t.notifications.title}>{!!notes.length && <>{notes.some((n) => !n.read) && <Button look="plain" onClick={readNotes}>{t.notifications.markRead}</Button>}<Button look="quiet" onClick={clearNotes}>{t.notifications.clear}</Button></>}</PageHead>
      {notes.length ? [...days].map(([day, list]) => (
        <section key={day} aria-label={dateLong(locale, day)} className="mb-6 grid gap-x-8 gap-y-2 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <h2 className="font-sans text-sm font-medium tracking-normal text-soft [font-stretch:100%] lg:pt-4">{dateLong(locale, day)}</h2>
          <ul className="divide-y overflow-hidden rounded-panel border bg-surface">{list.map((n) => <NoteLine key={n.id} note={n} full />)}</ul>
        </section>
      )) : <Empty title={t.notifications.empty} body={t.notifications.emptyBody} />}
    </>
  );
}
