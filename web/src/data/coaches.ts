/** Coaches are lettered with the Bangla alphabet; the site spells those letters out in English. */
const LETTERS: Record<string, string> = {
  KA: 'ক', KHA: 'খ', GA: 'গ', GHA: 'ঘ', UMA: 'ঙ', CHA: 'চ', SCHA: 'ছ', JA: 'জ', JHA: 'ঝ', NEO: 'ঞ', TA: 'ট', THA: 'ঠ', DA: 'ড', DHA: 'ঢ',
};
/** The painted letter for a coach. Extra coaches are named like XTR1, and keep that name. */
export const coachLetter = (coach: string) => LETTERS[coach.toUpperCase()] ?? coach;
