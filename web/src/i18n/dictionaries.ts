import { bn } from './bn';
import { en, type Dictionary } from './en';
import type { Locale } from './config';

export const dictionary = (locale: Locale): Dictionary => (locale === 'bn' ? bn : en);
export type { Dictionary };
