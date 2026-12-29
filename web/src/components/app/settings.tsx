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
import { PageHead, PageSkeleton, Panel } from '../ui/bits';
import { Button, ButtonLink, buttonClass } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Segments, Switch } from '../ui/field';
import { usePathname, useRouter } from 'next/navigation';
import { fmt } from '@/i18n/config';
import pkg from '../../../package.json';

/** One setting: what it is on the left, the control on the right. */
function Row({ name, hint, children }: { name: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <div className="grid items-center gap-x-8 gap-y-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"><div><p className="font-medium">{name}</p>{hint && <p className="text-sm text-soft">{hint}</p>}</div><div className="min-w-0 md:justify-self-end">{children}</div></div>;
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
    Object.assign(document.createElement('a'), { href: url, download: 'railpilot.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const groups = [['look', t.settings.look], ['tool', t.settings.booking], ['alerts', t.settings.alerts], ['data', t.settings.data], ['limits', t.settings.unavailable]] as const;
  const rows = 'divide-y';

  return (
    <>
      <PageHead title={t.settings.title} />
      <div className="grid items-start gap-x-10 gap-y-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label={t.settings.title} className="sticky top-16 max-lg:hidden"><ul className="border-l text-sm">{groups.map(([id, name]) => <li key={id}><a href={`#${id}`} className="-ml-px flex min-h-9 items-center border-l-2 border-transparent pl-4 text-soft hover:border-brand hover:text-ink">{name}</a></li>)}</ul><p className="mt-5 text-sm text-soft">{t.brand}<br />{fmt(t.settings.version, { v: pkg.version })}</p></nav>
        <div className="min-w-0 space-y-4">
          <Panel id="look" flush title={t.settings.look}><div className={rows}>
            <Row name={t.common.theme}><Segments label={t.common.theme} className="md:w-88" value={choice} onChange={setTheme} options={[{ value: 'light', label: t.common.light }, { value: 'dark', label: t.common.dark }, { value: 'system', label: t.common.system }]} /></Row>
            <Row name={t.common.language}><Segments label={t.common.language} className="md:w-88" value={locale} onChange={(l) => router.replace(path.replace(/^\/(en|bn)/, `/${l}`), { scroll: false })} options={LOCALES.map((l) => ({ value: l, label: <span lang={l}>{l === 'en' ? 'English' : 'বাংলা'}</span> }))} /></Row>
          </div></Panel>
          <Panel id="tool" flush title={t.settings.booking}>
            <Row name={engine ? t.engine[engine.kind] : t.engine.none} hint={state ? fmt(t.engine.connected, { engine: t.engine[engine!.kind] }) : t.engine.none}><ButtonLink href={href('/app/connect')} look="quiet">{t.settings.change}</ButtonLink></Row>
          </Panel>
          <Panel id="alerts" flush title={t.settings.alerts}><div className={`${rows} px-5`}>
            <Switch label={t.settings.browserNotes} hint={allowed === 'denied' ? t.settings.blocked : allowed === 'unsupported' ? t.settings.unsupported : t.settings.browserNotesBody} checked={prefs.browserNotifications && allowed === 'granted'} disabled={allowed === 'denied' || allowed === 'unsupported'} onChange={browserNotes} />
            <Switch label={t.settings.sound} hint={<>{t.settings.soundBody} <button type="button" onClick={playChime} className="font-medium text-link underline underline-offset-4">{t.settings.playSound}</button></>} checked={prefs.sound} onChange={(sound) => setPrefs({ sound })} />
          </div></Panel>
          <Panel id="data" flush title={t.settings.data}><div className={rows}>
            <p className="px-5 py-4 text-sm text-soft">{t.settings.dataBody} <Link href={href('/privacy')} className="font-medium text-link underline underline-offset-4">{t.settings.privacy}</Link></p>
            <Row name={t.settings.export} hint={t.settings.exportBody}><button type="button" className={buttonClass('quiet')} onClick={download}>{t.settings.export}</button></Row>
            <Row name={t.settings.erase} hint={t.settings.eraseBody}><Button look="quiet" className="!text-bad" onClick={() => setAsking(true)}>{t.settings.erase}</Button></Row>
          </div></Panel>
          <Panel id="limits" title={t.settings.unavailable}><ul className="space-y-2 text-sm text-soft">{t.settings.unavailableItems.map((x) => <li key={x} className="border-l-2 pl-3">{x}</li>)}</ul><p className="mt-5 text-sm text-soft lg:hidden">{fmt(t.settings.version, { v: pkg.version })}</p></Panel>
        </div>
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} title={t.settings.eraseSure} footer={<><Button look="quiet" onClick={() => setAsking(false)}>{t.common.cancel}</Button><Button look="danger" onClick={async () => {
        forgetAgent();
        eraseAll();
        await usePassengers.getState().erase();
        selectEngine(useApp.getState().prefs.engine, true);
        setTheme('system');
        setAsking(false);
        show({ tone: 'info', title: t.settings.erased });
      }}>{t.settings.erase}</Button></>}><p className="text-soft">{t.settings.eraseSureBody}</p></Dialog>
    </>
  );
}
