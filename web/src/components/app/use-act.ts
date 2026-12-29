'use client';

import { useState } from 'react';
import type { StartResult } from '@/engine/types';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';

/** Runs something on the booking tool, and keeps what went wrong ready to show. */
export function useAct() {
  const { t, locale } = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function act(work: () => Promise<StartResult | void> | undefined) {
    setBusy(true);
    setProblem('');
    try {
      const result = await work();
      if (result && !result.ok) setProblem(result.problems.map((p) => engineText(locale, p)).join(' '));
    } catch { setProblem(t.booking.problemGeneric); }
    setBusy(false);
  }
  return { act, busy, problem };
}
