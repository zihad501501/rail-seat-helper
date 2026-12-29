'use client';

import { useState, type ReactNode } from 'react';
import { CheckCircleIcon, CopyIcon, FlaskIcon, PuzzlePieceIcon, TerminalWindowIcon } from '@phosphor-icons/react';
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
import { PageHead, PageSkeleton } from '../ui/bits';
import { Button, buttonClass } from '../ui/button';
import { inputClass } from '../ui/field';

const ERRORS: Record<PairError, 'errUnreachable' | 'errCode' | 'errLocked' | 'errOrigin'> = { unreachable: 'errUnreachable', 'wrong-code': 'errCode', locked: 'errLocked', origin: 'errOrigin' };

export function ConnectPage() {
  const { t } = useT();
  const loaded = useLoaded();
  const { engine, state, settled } = useEngine();
  const setPrefs = useApp((s) => s.setPrefs);
  if (!loaded || !engine) return <PageSkeleton />;
  const use = (kind: EngineKind) => { setPrefs({ engine: kind }); selectEngine(kind); };
  const on = (kind: EngineKind) => engine.kind === kind;

  return (
    <div className="max-w-4xl">
      <PageHead title={t.connect.title} lead={t.connect.lead} />
      <div className="space-y-5">
        <Choice icon={<PuzzlePieceIcon size={28} aria-hidden />} title={t.connect.extTitle} body={t.connect.extBody} tag={t.connect.recommended} on={on('extension')} onUse={() => use('extension')}>
          {state ? (
            <div className="flex gap-3 rounded-control bg-good-tint p-4 text-good"><CheckCircleIcon size={22} weight="fill" aria-hidden className="shrink-0" /><div><p className="font-medium">{t.connect.extOk}</p><p className="text-sm">{fmt(t.connect.extVersion, { v: state.version })}. {state.login.saved ? fmt(t.connect.extLogin, { phone: state.login.maskedPhone }) : t.connect.extNoLogin}</p></div></div>
          ) : (
            <>
              <ol className="list-decimal space-y-2.5 pl-5 marker:font-medium marker:text-link">{t.connect.extSteps.map((s) => <li key={s} className="pl-1.5">{s}</li>)}</ol>
              <p className="mt-4 text-sm text-soft">{t.connect.phoneNote}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3"><a href={`${REPO_URL}/archive/refs/heads/main.zip`} className={buttonClass()}>{t.connect.download}</a>
                <Button look="quiet" onClick={() => selectEngine('extension', true)}>{t.connect.check}</Button><p role="status" className="flex items-center gap-2 text-sm text-soft"><i aria-hidden className="size-2 animate-pulse rounded-full bg-line-strong" />{settled ? t.connect.extWaiting : t.common.loading}</p></div>
            </>
          )}
        </Choice>
        <Choice icon={<TerminalWindowIcon size={28} aria-hidden />} title={t.connect.agentTitle} body={t.connect.agentBody} on={on('agent')} onUse={() => use('agent')}><Agent /></Choice>
        <Choice icon={<FlaskIcon size={28} aria-hidden />} title={t.connect.practiceTitle} body={t.connect.practiceBody} on={on('practice')} onUse={() => use('practice')} />
      </div>
    </div>
  );
}

function Choice({ icon, title, body, tag, on, onUse, children }: { icon: ReactNode; title: string; body: string; tag?: string; on: boolean; onUse: () => void; children?: ReactNode }) {
  const { t } = useT();
  return (
    <section aria-label={title} className={cx('rounded-surface border p-5 transition-colors sm:p-7', on ? 'border-action bg-surface shadow-lift' : 'bg-transparent')}>
      <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
        <span className="text-link">{icon}</span>
        <div className="min-w-0 flex-1 basis-60"><h2 className="flex flex-wrap items-center gap-x-3 text-lg">{title}{tag && <span className="rounded-board bg-board-soft px-2 py-0.5 text-xs font-medium">{tag}</span>}</h2><p className="mt-1 max-w-[60ch] text-soft">{body}</p></div>
        {on ? <span className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-good"><CheckCircleIcon size={18} weight="fill" aria-hidden />{t.connect.current}</span> : <Button look="quiet" aria-label={`${t.connect.use}: ${title}`} onClick={onUse}>{t.connect.use}</Button>}
      </div>
      {on && children && <div className="mt-6 border-t pt-6">{children}</div>}
    </section>
  );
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
    return <div className="flex flex-wrap items-center justify-between gap-4 rounded-control bg-good-tint p-4 text-good"><p className="flex gap-3 font-medium"><CheckCircleIcon size={22} weight="fill" aria-hidden />{t.connect.paired}</p><Button look="quiet" size="sm" onClick={() => { forgetAgent(); selectEngine('agent', true); }}>{t.connect.unpair}</Button></div>;
  }
  return (
    <>
      <ol className="list-decimal space-y-2.5 pl-5 marker:font-medium marker:text-link">{t.connect.agentSteps.map((s) => <li key={s} className="pl-1.5">{s}</li>)}</ol>
      <div className="mt-5 flex items-center gap-2 rounded-control bg-coach-deep py-1.5 pr-1.5 pl-4 text-coach-ink on-coach">
        <code aria-label={t.connect.agentCommand} className="thin-scroll grow overflow-x-auto py-2 text-sm whitespace-nowrap" tabIndex={0}>{command}</code>
        <Button look="coach" size="sm" icon={<CopyIcon size={15} aria-hidden />} onClick={async () => { await navigator.clipboard.writeText(command); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? t.connect.copied : t.connect.copy}</Button>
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
        <Button type="submit" className="!min-h-12" disabled={busy || digits(code).length !== 8}>{t.connect.pair}</Button>
      </form>
      {error && <p id="code-error" role="alert" className="mt-3 max-w-[60ch] text-sm text-bad">{t.connect[ERRORS[error]]}</p>}
    </>
  );
}
