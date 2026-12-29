export const LOCALES = ['en', 'bn'] as const;
export type Locale = (typeof LOCALES)[number];
export const isLocale = (value: string): value is Locale => (LOCALES as readonly string[]).includes(value);

/** Fills {name} placeholders. */
export const fmt = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, key) => String(values[key] ?? all));
