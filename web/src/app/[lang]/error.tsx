'use client';

import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/context';

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useT();
  return <div role="alert" className="mx-auto max-w-xl px-6 py-24"><h1 className="text-3xl">{t.error.title}</h1><p className="mt-3 mb-6 text-soft">{t.error.body}</p><Button onClick={reset}>{t.error.retry}</Button></div>;
}
