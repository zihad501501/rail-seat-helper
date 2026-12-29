'use client';

import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/context';

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useT();
  return <div role="alert" className="mx-auto w-full max-w-3xl px-4 py-20"><div className="rounded-panel border border-l-4 border-l-bad bg-surface p-7 sm:p-10"><h1 className="text-2xl sm:text-3xl">{t.error.title}</h1><p className="mt-3 mb-7 text-soft">{t.error.body}</p><Button onClick={reset}>{t.error.retry}</Button></div></div>;
}
