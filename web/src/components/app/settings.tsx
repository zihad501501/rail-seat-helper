'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { LOCALES } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useLoaded } from '@/lib/hooks';
import { playChime } from '@/lib/sound';
import { setTheme, useTheme } from '@/lib/theme';
import { useApp } from '@/store/app';
import { forgetAgent } from '@/engine/agent';
import { selectEngine, useEngine } from '@/store/engine';
import { usePassengers } from '@/store/passengers';
import { useToasts } from '@/store/toasts';
import { PageHead, PageSkeleton } from '../ui/bits';
import { Button, ButtonLink, buttonClass } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Segments, Switch } from '../ui/field';
import { usePathname, useRouter } from 'next/navigation';
import { fmt } from '@/i18n/config';
import pkg from '../../../package.json';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-x-10 gap-y-3 border-t py-8 first:border-0 first:pt-0 md:grid-cols-[12rem_1fr]"><h2 className="text-lg">{title}</h2><div className="min-w-0">{children}</div></section>;
}

export function SettingsPage() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const router = useRouter();
  const path = usePathname();
  const choice = useTheme((s) => s.choice);
  const { prefs, setPrefs, eraseAll } = useApp();
  const { engine, state } = useEngine();
  const show = useToasts((s) => s.show);
  const [asking, setAsking] = useState(false);
  const [permission, setPermission] = useState<string | null>(null);
  if (!loaded) return <PageSkeleton />;
  const allowed = permission ?? ('Notification' in window ? Notification.permission : 'unsupported');

  async function browserNotes(on: boolean) {
    if (!on) { setPrefs({ browserNotifications: false }); return; }
    const answer = await Notification.requestPermission();
    setPermission(answer);
    setPrefs({ browserNotifications: answer === 'granted' });
  }
  function download() {
    const { trip, records, notes } = useApp.getState();
    const url = URL.createObjectURL(new Blob([JSON.stringify({ trip: { ...trip, passengers: [] }, records, notes, prefs }, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'rail-seat-helper.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  return (
    <div className="max-w-4xl">
      <PageHead title={t.settings.title} />
      <Group title={t.settings.look}>
        <p className="mb-2 text-sm font-medium">{t.common.theme}</p>
        <Segments label={t.common.theme} className="max-w-md" value={choice} onChange={setTheme} options={[{ value: 'light', label: t.common.light }, { value: 'dark', label: t.common.dark }, { value: 'system', label: t.common.system }]} />
        <p className="mt-6 mb-2 text-sm font-medium">{t.common.language}</p>
        <Segments label={t.common.language} className="max-w-xs" value={locale} onChange={(l) => router.replace(path.replace(/^\/(en|bn)/, `/${l}`), { scroll: false })} options={LOCALES.map((l) => ({ value: l, label: <span lang={l}>{l === 'en' ? 'English' : 'বাংলা'}</span> }))} />
      </Group>
      <Group title={t.settings.booking}>
        <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="font-medium">{engine ? t.engine[engine.kind] : t.engine.none}</p><p className="text-sm text-soft">{state ? fmt(t.engine.connected, { engine: t.engine[engine!.kind] }) : t.engine.none}</p></div><ButtonLink href={href('/app/connect')} look="quiet">{t.settings.change}</ButtonLink></div>
      </Group>
      <Group title={t.settings.alerts}>
        <div className="-mt-4 divide-y">
          <Switch label={t.settings.browserNotes} hint={allowed === 'denied' ? t.settings.blocked : allowed === 'unsupported' ? t.settings.unsupported : t.settings.browserNotesBody} checked={prefs.browserNotifications && allowed === 'granted'} disabled={allowed === 'denied' || allowed === 'unsupported'} onChange={browserNotes} />
          <Switch label={t.settings.sound} hint={<>{t.settings.soundBody} <button type="button" onClick={playChime} className="font-medium text-link underline underline-offset-4">{t.settings.playSound}</button></>} checked={prefs.sound} onChange={(sound) => setPrefs({ sound })} />
        </div>
      </Group>
      <Group title={t.settings.data}>
        <p className="text-soft">{t.settings.dataBody} <Link href={href('/privacy')} className="text-link underline underline-offset-4">{t.settings.privacy}</Link></p>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div><button type="button" className={buttonClass('quiet')} onClick={download}>{t.settings.export}</button><p className="mt-2 text-sm text-soft">{t.settings.exportBody}</p></div>
          <div><Button look="quiet" className="!text-bad" onClick={() => setAsking(true)}>{t.settings.erase}</Button><p className="mt-2 text-sm text-soft">{t.settings.eraseBody}</p></div>
        </div>
      </Group>
      <Group title={t.settings.unavailable}>
        <ul className="list-disc space-y-2 pl-5 text-soft marker:text-line-strong">{t.settings.unavailableItems.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="mt-8 text-sm text-soft">{fmt(t.settings.version, { v: pkg.version })}</p>
      </Group>
      <Dialog open={asking} onClose={() => setAsking(false)} title={t.settings.eraseSure} footer={<><Button look="quiet" onClick={() => setAsking(false)}>{t.common.cancel}</Button><Button look="danger" onClick={async () => {
        forgetAgent();
        eraseAll();
        await usePassengers.getState().erase();
        selectEngine(useApp.getState().prefs.engine, true);
        setTheme('system');
        setAsking(false);
        show({ tone: 'info', title: t.settings.erased });
      }}>{t.settings.erase}</Button></>}><p className="text-soft">{t.settings.eraseSureBody}</p></Dialog>
    </div>
  );
}
