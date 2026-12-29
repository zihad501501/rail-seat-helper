import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { engineText, isKnownEngineText, needsPerson } from '@/i18n/engine-text';

const src = join(import.meta.dirname, '../../../bdrailway_bot/chrome_extension/src');
const read = (file: string) => readFileSync(join(src, file), 'utf8');

/** The extension shows these itself, as system notifications or in its own window. The website never receives them. */
const NOT_SENT = [
  /^Plays the alert/, /^Check the seats, press/, /^Check them, then/, /^3 to 3/, /^Open Rail Seat Helper/, /^Sign in on the railway site so/, /^Keep this device on/,
  /^Checking your early sign-in/, /^The railway tab was closed\. Start/, /^3\. Your booking is set up/, /^It was closed or restarted/, /^Connect from the extension/, /^Only secure websites/,
];

/** Every sentence the extension can put in a status, with sample values where it has placeholders. */
function sentences() {
  const values: [RegExp, string][] = [
    [/choice\.name/, 'TURNA (742)'], [/choice\.cls/, 'S_CHAIR'], [/seat\.title/, 'KA-1'], [/held\.join/, 'KA-1, KA-2'], [/toSiteDate/, '09-Jan-2027'],
    [/option\.name/, 'KA'], [/name\(next\.from\)/, 'Dhaka'], [/name\(next\.to\)/, 'Sylhet'], [/error\.message/, 'x'], [/./, '3'],
  ];
  const found: string[] = [];
  for (const file of ['background.js', 'content.js', 'web-link.js']) {
    for (const [, , text] of read(file).matchAll(/(message: (?:armed \? )?|stop\(|leave\(|problems: \[|again\(|: )(['`])((?:(?!\2).)+)\2/g).map((m) => [m[0], m[1], m[3]] as const)) {
      if (!/^[A-Z$].* .*\S[.)}]$/.test(text)) continue;
      if (text.includes('slowDown')) continue; // Nested. Its parts are checked below.
      found.push(text.replace(/\$\{((?:[^{}]|\{[^}]*\})+)\}/g, (_, code: string) => values.find(([p]) => p.test(code))![1]));
    }
  }
  return [...new Set(found)].filter((s) => !NOT_SENT.some((p) => p.test(s)));
}

describe.runIf(existsSync(src))('the extension’s messages', () => {
  it('finds them', () => expect(sentences().length).toBeGreaterThan(20));
  it.each(sentences())('has Bangla for: %s', (text) => expect(isKnownEngineText(text)).toBe(true));
});

describe('engine text', () => {
  it('leaves English alone and passes unknown text through', () => {
    expect(engineText('en', 'Stopped.')).toBe('Stopped.');
    expect(engineText('bn', 'Something new')).toBe('Something new');
  });
  it('translates the parts of a combined message', () => {
    const text = engineText('bn', 'No matching seats right now. Checking again in about 12 s.');
    expect(text).toContain('১২');
    expect(text).not.toMatch(/[a-z]/i);
  });
  it('knows when the person is needed', () => {
    expect(needsPerson('Complete the security check on the page. I will carry on after it.')).toBe('check');
    expect(needsPerson('Please sign in inside the visible browser window.')).toBe('signin');
    expect(needsPerson('The railway site asked me to slow down. Checking again in about 60 s.')).toBe('slow');
    expect(needsPerson('Loading trains.')).toBeNull();
  });
});
