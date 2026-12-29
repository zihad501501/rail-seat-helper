'use client';

import { useState } from 'react';
import { CopyIcon, FlaskIcon, PuzzlePieceIcon, TerminalWindowIcon } from '@phosphor-icons/react';
import { forgetAgent, isAgentPaired, pairAgent, type PairError } from '@/engine/agent';
import type { EngineKind } from '@/engine/types';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { useLoaded } from '@/lib/hooks';
import { REPO_URL } from '@/lib/site';
import { useApp } from '@/store/app';
import { selectEngine, useEngine } from '@/store/engine';
import { digits } from '@/store/passengers';
import { number } from '@/lib/time';
import { Lamp, PageHead, PageSkeleton, SourceTag, Status, type Tone } from '../ui/bits';
import { Button, ButtonLink, buttonClass } from '../ui/button';
import { inputClass } from '../ui/field';

const ERRORS: Record<PairError, 'errUnreachable' | 'errCode' | 'errLocked' | 'errOrigin'> = { unreachable: 'errUnreachable', 'wrong-code': 'errCode', locked: 'errLocked', origin: 'errOrigin' };

export function ConnectPage() {
  const { t, href } = useT();
  const loaded = useLoaded();
  const { engine, state, settled } = useEngine();
  const setPrefs = useApp((s) => s.setPrefs);
  if (!loaded || !engine) return <PageSkeleton />;
  const use = (kind: EngineKind) => { setPrefs({ engine: kind }); selectEngine(kind); };
  const on = (kind: EngineKind) => engine.kind === kind;

  const tools = [
    ['extension', t.connect.extTitle, t.connect.extBody, PuzzlePieceIcon], ['agent', t.connect.agentTitle, t.connect.agentBody, TerminalWindowIcon], ['practice', t.connect.practiceTitle, t.connect.practiceBody, FlaskIcon],
  ] as const;
  const [kind, title, body] = tools.find(([k]) => k === engine.kind)!;
  const tone: Tone = !state ? 'idle' : state.source === 'simulated' ? 'warn' : 'good';
  const wire = <span aria-hidden className={cx('relative h-8 w-px justify-self-center overflow-hidden lg:h-px lg:w-full', state ? 'bg-brand' : 'bg-line-strong')}>{!state && <i className="absolute inset-0 bg-[repeating-linear-gradient(90deg,var(--canvas)_0_4px,transparent_4px_9px)] max-lg:bg-[repeating-linear-gradient(0deg,var(--canvas)_0_4px,transparent_4px_9px)]" />}</span>;
  const node = 'flex flex-col justify-center rounded-panel border bg-surface px-5 py-4';

  return (
    <>
      <PageHead title={t.connect.title} lead={t.connect.lead} />
      <div className="grid items-center lg:grid-cols-[13rem_minmax(1.5rem,1fr)_minmax(0,30rem)_minmax(1.5rem,1fr)_13rem]">
        <div className={node}><p className="font-semibold">{t.connect.website}</p><Status tone="good" className="font-normal text-soft">{t.home.websiteOk}</Status></div>
        {wire}
        <div role="group" aria-label={t.connect.choose} className="overflow-hidden rounded-panel border-2 border-ink bg-surface">
          {tools.map(([k, name, , Icon]) => (
            <button key={k} type="button" aria-pressed={on(k)} onClick={() => use(k)} className={cx('flex min-h-15 w-full items-center gap-4 border-b px-5 text-left transition-colors last:border-0', on(k) ? 'bg-tint' : 'hover:bg-canvas')}>
              <Icon size={22} aria-hidden className={on(k) ? 'text-link' : 'text-soft'} />
              <span className="grow font-medium">{name}{k === 'extension' && <span className="block text-xs font-normal text-soft">{t.connect.recommended}</span>}</span>
              {on(k) ? <Status tone={tone} className="text-right">{state ? t.connect.current : t.home.waiting}</Status> : <span className="text-sm text-link">{t.connect.use}</span>}
            </button>
          ))}
        </div>
        {engine.kind === 'practice' ? <span aria-hidden className="h-8 lg:h-px" /> : wire}
        <div className={cx(node, engine.kind === 'practice' && 'border-dashed bg-transparent')}><p className="font-semibold">{t.connect.railway}</p><p className="text-sm text-soft">{engine.kind === 'practice' ? t.connect.direct : t.landing.parts[2].where}</p></div>
      </div>

      <section aria-labelledby="tool" className="mt-8 rounded-panel border bg-surface">
        <header className="border-b px-5 py-5 sm:px-8"><h2 id="tool" className="text-xl">{title}</h2><p className="mt-1.5 max-w-[70ch] text-soft">{body}</p></header>
        <div className="px-5 py-6 sm:px-8">
          {kind === 'extension' && (state ? (
            <div><Status tone="good" live className="text-lg">{t.connect.extOk}</Status><p className="mt-1 pl-4 text-soft">{fmt(t.connect.extVersion, { v: state.version })}. {state.login.saved ? fmt(t.connect.extLogin, { phone: state.login.maskedPhone }) : t.connect.extNoLogin}</p></div>
          ) : (
            <>
              <Steps items={t.connect.extSteps} />
              <div className="mt-7 flex flex-wrap items-center gap-2.5"><a href={`${REPO_URL}/archive/refs/heads/main.zip`} className={buttonClass()}>{t.connect.download}</a>
                <Button look="quiet" onClick={() => selectEngine('extension', true)}>{t.connect.check}</Button><p role="status" className="flex items-center gap-2.5 pl-2 text-sm text-soft"><Lamp tone="now" live />{settled ? t.connect.extWaiting : t.common.loading}</p></div>
              <p className="mt-5 text-sm text-soft">{t.connect.phoneNote}</p>
            </>
          ))}
          {kind === 'agent' && <Agent />}
          {kind === 'practice' && <div className="flex flex-wrap items-center gap-4"><SourceTag kind="simulated" /><ButtonLink href={href('/app/trip')}>{t.home.planTrip}</ButtonLink></div>}
        </div>
      </section>
    </>
  );
}

function Steps({ items }: { items: string[] }) {
  const { locale } = useT();
  return <ol className={cx('grid gap-x-8 gap-y-6 md:grid-cols-2', items.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-4')}>{items.map((s, i) => <li key={s} className="border-t-2 border-ink pt-3"><span aria-hidden className="figure block text-xl font-semibold">{number(locale, i + 1)}</span><span className="mt-1 block text-sm [overflow-wrap:anywhere]">{s}</span></li>)}</ol>;
}

function Agent() {
  const { t } = useT();
  const state = useEngine((s) => s.state);
  const [code, setCode] = useState('');
  const [error, setError] = useState<PairError | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const command = `bdrail agent --allow-origin ${location.origin}`;
  if (state && isAgentPaired()) {
    return <div className="flex flex-wrap items-center justify-between gap-4"><Status tone={state.source === 'simulated' ? 'warn' : 'good'} live className="text-lg">{t.connect.paired}</Status><Button look="quiet" size="sm" onClick={() => { forgetAgent(); selectEngine('agent', true); }}>{t.connect.unpair}</Button></div>;
  }
  return (
    <>
      <Steps items={t.connect.agentSteps} />
      <div className="on-deep mt-7 flex items-center gap-2 rounded-control bg-deep py-1.5 pr-1.5 pl-4 text-deep-ink">
        <code aria-label={t.connect.agentCommand} className="thin-scroll grow overflow-x-auto py-2 text-sm whitespace-nowrap" tabIndex={0}>{command}</code>
        <Button look="ghost" size="sm" icon={<CopyIcon size={15} aria-hidden />} onClick={async () => { await navigator.clipboard.writeText(command); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? t.connect.copied : t.connect.copy}</Button>
      </div>
      <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const problem = await pairAgent(digits(code));
        setBusy(false);
        setError(problem);
        if (!problem) selectEngine('agent', true);
      }}>
        <div><label htmlFor="code" className="mb-1.5 block text-sm font-medium">{t.connect.code} <span className="font-normal text-soft">({t.connect.codeHint})</span></label><input id="code" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} aria-describedby={error ? 'code-error' : undefined} aria-invalid={!!error || undefined} className={cx(inputClass(!!error), 'nums !w-48 text-lg tracking-[.12em]')} /></div>
        <Button type="submit" className="!min-h-11" disabled={busy || digits(code).length !== 8}>{t.connect.pair}</Button>
      </form>
      {error && <p id="code-error" role="alert" className="mt-3 max-w-[60ch] text-sm text-bad">{t.connect[ERRORS[error]]}</p>}
    </>
  );
}
