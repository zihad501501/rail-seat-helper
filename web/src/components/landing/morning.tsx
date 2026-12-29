'use client';

import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';

/** The opening morning as a stretch of line with five stops. The rail is laid as you scroll. */
export function Morning() {
  const { t } = useT();
  const ref = useRef<HTMLOListElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 60%'] });
  const drawn = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });
  return (
    <section id="how" className="mx-auto max-w-7xl px-4 py-20 sm:px-8 sm:py-28">
      <h2 className="max-w-[18ch] text-3xl sm:text-4xl">{t.landing.howTitle}</h2>
      <p className="mt-3 text-lg text-soft">{t.landing.howLead}</p>
      <ol ref={ref} className="relative mt-12 grid gap-9 pl-9 lg:mt-16 lg:grid-cols-5 lg:gap-7 lg:pt-14 lg:pl-0">
        {/* The same line twice: upright beside the list on phones, level above it on wide screens. */}
        <span aria-hidden className="absolute top-2 bottom-2 left-[9px] w-1 bg-line lg:inset-x-0 lg:top-[9px] lg:bottom-auto lg:h-1 lg:w-full" />
        <motion.span aria-hidden style={{ scaleY: still ? 1 : drawn }} className="absolute top-2 bottom-2 left-[9px] w-1 origin-top bg-link lg:hidden" />
        <motion.span aria-hidden style={{ scaleX: still ? 1 : drawn }} className="absolute inset-x-0 top-[9px] hidden h-1 origin-left bg-link lg:block" />
        {t.landing.steps.map((step, i) => (
          <li key={step.title} className="relative">
            <span aria-hidden className={cx('absolute top-0.5 -left-9 size-[22px] rounded-full border-4 border-link lg:-top-14 lg:left-0', i === 2 ? 'bg-board' : 'bg-canvas')} />
            <p className="font-medium text-link">{step.time}</p>
            <h3 className="mt-0.5 text-xl">{step.title}</h3>
            <p className="mt-2 max-w-[46ch] text-soft">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
