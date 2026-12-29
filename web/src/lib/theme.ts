import { create } from 'zustand';

export type ThemeChoice = 'light' | 'dark' | 'system';
export const THEME_KEY = 'theme';

/** Runs in <head> before anything is painted, so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}')}catch(e){}var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'})()`;

interface ThemeStore { choice: ThemeChoice; dark: boolean }
export const useTheme = create<ThemeStore>(() => ({ choice: 'system', dark: false }));

const saved = (): ThemeChoice => {
  try { const v = localStorage.getItem(THEME_KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; }
};
export function applyTheme(choice = saved()) {
  const dark = choice === 'dark' || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a0e1a' : '#f5f6f9');
  useTheme.setState({ choice, dark });
}
export function setTheme(choice: ThemeChoice) {
  try { if (choice === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, choice); } catch { /* Storage is blocked. It still applies to this visit. */ }
  const root = document.documentElement;
  root.classList.add('theme-moving');
  applyTheme(choice);
  setTimeout(() => root.classList.remove('theme-moving'), 400);
}
