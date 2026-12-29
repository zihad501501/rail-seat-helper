'use client';

import { useEffect } from 'react';
import { BellRingingIcon, CheckCircleIcon, InfoIcon, WarningIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { useLoaded } from '@/lib/hooks';
import { noteText } from '@/lib/notes';
import { moment } from '@/lib/time';
import { useApp, type Note } from '@/store/app';
import { Empty, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { Button } from '../ui/button';

const ICONS = { info: [InfoIcon, 'text-link'], good: [CheckCircleIcon, 'text-good'], warn: [WarningIcon, 'text-warn'], bad: [BellRingingIcon, 'text-bad'] } as const;

export function NoteLine({ note, full }: { note: Note; full?: boolean }) {
  const { t, locale } = useT();
  const { title, body, tone } = noteText(t, locale, note);
  const [Icon, colour] = ICONS[tone];
  return (
    <li className={cx('flex gap-3.5', full ? 'py-4.5' : 'py-3')}>
      <Icon size={20} weight="fill" aria-hidden className={cx('mt-0.5 shrink-0', colour)} />
      <div className="min-w-0 grow">
        <p className="font-medium">{title}</p>
        {full && body && <p className="text-soft">{body}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft"><time dateTime={new Date(note.at).toISOString()}>{moment(locale, note.at)}</time>{note.source === 'simulated' && <SourceTag kind="simulated" />}</p>
      </div>
    </li>
  );
}

export function NotificationsPage() {
  const { t } = useT();
  const loaded = useLoaded();
  const { notes, readNotes, clearNotes } = useApp();
  // Seeing the list is reading it.
  useEffect(() => { if (loaded) return () => readNotes(); }, [loaded, readNotes]);
  if (!loaded) return <PageSkeleton />;
  return (
    <div className="max-w-3xl">
      <PageHead title={t.notifications.title}>{!!notes.length && <div className="flex gap-2">{notes.some((n) => !n.read) && <Button look="plain" onClick={readNotes}>{t.notifications.markRead}</Button>}<Button look="quiet" onClick={clearNotes}>{t.notifications.clear}</Button></div>}</PageHead>
      {notes.length ? <ul className="divide-y border-y">{notes.map((n) => <NoteLine key={n.id} note={n} full />)}</ul> : <Empty title={t.notifications.empty} body={t.notifications.emptyBody} />}
    </div>
  );
}
