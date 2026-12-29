'use client';

import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { useT } from '@/i18n/context';
import { noteText } from '@/lib/notes';
import { playChime } from '@/lib/sound';
import { applyTheme } from '@/lib/theme';
import { useApp } from '@/store/app';
import { selectEngine, setNoteListener } from '@/store/engine';
import { usePassengers } from '@/store/passengers';
import { useToasts } from '@/store/toasts';
import { Toaster } from './toaster';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Loads what this browser saved, keeps the booking tool connected, and turns its news into alerts. */
export function Runtime({ children }: { children: ReactNode }) {
  const { t, locale } = useT();

  useIsoLayoutEffect(() => {
    applyTheme();
    document.cookie = `NEXT_LOCALE=${locale}; path=/; max-age=31536000; samesite=lax`;
    const device = matchMedia('(prefers-color-scheme: dark)');
    const follow = () => applyTheme();
    device.addEventListener('change', follow);
    return () => device.removeEventListener('change', follow);
  }, [locale]);

  useEffect(() => {
    setNoteListener((note) => {
      const { title, body, tone } = noteText(t, locale, note);
      const { prefs } = useApp.getState();
      useToasts.getState().show({ title, body, tone, sticky: note.kind === 'held' || note.kind === 'signin' || note.kind === 'check' });
      if (prefs.sound && ['held', 'signin', 'check'].includes(note.kind)) playChime();
      if (prefs.browserNotifications && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification(title, { body, icon: '/icon-192.png', tag: note.kind }); } catch { /* Phones only allow these from a service worker. */ }
      }
    });
  }, [t, locale]);

  useEffect(() => {
    void (async () => {
      await useApp.persist.rehydrate();
      selectEngine(useApp.getState().prefs.engine);
      await usePassengers.getState().load();
    })();
  }, []);

  return <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 380, damping: 34 }}>{children}<Toaster /></MotionConfig>;
}
