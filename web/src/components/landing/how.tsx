'use client';

import { AppWindowIcon, ArrowLeftIcon, ArrowRightIcon, DesktopTowerIcon, TrainSimpleIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { WRAP } from './header';

/** The three programs involved, and exactly what passes between them. */
export function Parts() {
  const { t } = useT();
  const icons = [AppWindowIcon, DesktopTowerIcon, TrainSimpleIcon];
  const link = (there: string, back: string) => (
    <div className="flex flex-col justify-center gap-3 py-5 text-sm text-soft max-lg:pl-7 lg:px-5 lg:py-0">
      <p className="flex items-center gap-2 lg:border-b lg:border-line-strong lg:pb-2"><ArrowRightIcon size={16} aria-hidden className="shrink-0 text-link max-lg:rotate-90 lg:order-last lg:ml-auto" />{there}</p>
      <p className="flex items-center gap-2"><ArrowLeftIcon size={16} aria-hidden className="shrink-0 text-link max-lg:rotate-90" />{back}</p>
    </div>
  );
  const [a, b, c] = t.landing.parts.map((p, i) => {
    const Icon = icons[i];
    return (
      <div key={p.title} className={cx('p-6 sm:p-7', i === 1 ? 'rounded-panel bg-brand text-brand-ink' : i === 2 ? 'rounded-panel border border-dashed border-line-strong' : 'rounded-panel border bg-surface')}>
        <Icon size={28} aria-hidden /><h3 className="mt-5 text-lg">{p.title}</h3><p className={cx('text-sm', i === 1 ? 'opacity-90' : 'text-soft')}>{p.where}</p><p className="mt-3 text-sm">{p.body}</p>
      </div>
    );
  });
  return (
    <section id="how" className="border-t bg-canvas">
      <div className={`${WRAP} py-20 sm:py-28`}>
        <h2 className="max-w-[20ch] text-3xl sm:text-4xl">{t.landing.partsTitle}</h2>
        <p className="mt-4 max-w-[66ch] text-soft">{t.landing.partsLead}</p>
        <div className="mt-12 grid items-stretch lg:grid-cols-[1fr_13rem_1.1fr_13rem_1fr]">{a}{link(t.landing.sends, t.landing.returns)}{b}{link(t.landing.presses, t.landing.answers)}{c}</div>
      </div>
    </section>
  );
}

/** The opening morning as a log: the moment, then what happens and who does it. */
export function Morning() {
  const { t } = useT();
  return (
    <section className="border-t bg-surface">
      <div className={`${WRAP} grid gap-x-16 gap-y-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]`}>
        <div className="lg:sticky lg:top-28 lg:self-start"><h2 className="text-3xl sm:text-4xl lg:text-3xl xl:text-4xl"><span className="text-pretty">{t.landing.howTitle}</span></h2><p className="mt-4 text-soft">{t.landing.howLead}</p></div>
        <ol>{t.landing.steps.map((step, i) => (
          <li key={step.title} className="grid gap-x-8 gap-y-1 border-t py-7 first:border-0 first:pt-0 sm:grid-cols-[12rem_1fr]">
            <p className={cx('display text-xl sm:text-2xl', i === 2 ? 'text-signal-ink' : 'text-soft')}>{step.time}</p>
            <div><h3 className="text-lg">{step.title}</h3><p className="mt-1 max-w-[56ch] text-soft">{step.body}</p></div>
          </li>
        ))}</ol>
      </div>
    </section>
  );
}
