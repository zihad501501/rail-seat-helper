import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';

type Leaf = [path: string, text: string];
const leaves = (value: unknown, path = ''): Leaf[] => (typeof value === 'string' ? [[path, value]]
  : Object.entries(value as object).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k)));
const english = new Map(leaves(en));
const bangla = new Map(leaves(bn));
const holders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('dictionaries', () => {
  it('have the same entries', () => expect([...bangla.keys()].sort()).toEqual([...english.keys()].sort()));
  it('have the same placeholders', () => {
    for (const [path, text] of english) expect(holders(bangla.get(path) ?? ''), path).toEqual(holders(text));
  });
  it('have no empty text', () => {
    for (const [path, text] of [...english, ...bangla]) expect(text.trim(), path).not.toBe('');
  });
  it('leave no English sentence in the Bangla', () => {
    // Bangla text may hold a name or a command, but it always has Bangla letters unless it is only a name.
    // The credits list names of typefaces and icon sets.
    const latinOnly = [...bangla].filter(([path, text]) => !/^credits\.items\.\d+\.name$/.test(path) && !/[\u0980-\u09ff]/.test(text) && /[a-z]{2,} [a-z]{2,}/i.test(text));
    expect(latinOnly).toEqual([]);
  });
});
