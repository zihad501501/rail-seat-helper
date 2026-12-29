import { bnDigits, trainNameBn } from '@/data/trains-bn';
import { stationBn } from '@/lib/railway';
import { RAILWAY_DATA } from '@/engine/vendor/railway-data';
import { Railway } from '@/engine/vendor/railway';
import type { Locale } from './config';

/**
 * The booking tools report progress in English sentences. These turn the ones they use into Bangla.
 * tests/unit/engine-text.test.ts checks this list against the extension's source.
 */
const station = (name: string) => stationBn(Railway.findStation(RAILWAY_DATA, name) || name);
const train = (name: string) => {
  const m = /^(.*?)\s*\((\d+)\)$/.exec(name);
  return m ? `${trainNameBn(m[1])} (${bnDigits(m[2])})` : trainNameBn(name);
};
const n = bnDigits;

type Rule = [pattern: RegExp, say: (...groups: string[]) => string];
const RULES: Rule[] = [
  [/^(.*?) ?Checking again in about (\d+) s\.$/, (before, s) => `${before ? `${toBangla(before)} ` : ''}প্রায় ${n(s)} সেকেন্ড পর আবার দেখবে।`],
  [/^Signing in early & waiting for tickets to open\.$/, () => 'আগেভাগে সাইন ইন করছে, টিকিট ছাড়ার অপেক্ষায়।'],
  [/^Signing in early with your saved phone & password…$/, () => 'সংরক্ষিত নম্বর ও পাসওয়ার্ড দিয়ে সাইন ইন করছে…'],
  [/^Signing in early\.\.\.$/, () => 'আগেভাগে সাইন ইন করছে…'],
  [/^Signed in early! Waiting for tickets to open\.$/, () => 'সাইন ইন হয়েছে। টিকিট ছাড়ার অপেক্ষায়।'],
  [/^Waiting for the pretend opening\.$/, () => 'অনুশীলনের সময় শুরুর অপেক্ষায়।'],
  [/^Tickets are opening now\.$/, () => 'এখন টিকিট ছাড়া হচ্ছে।'],
  [/^Looking for seats\.$/, () => 'আসন খুঁজছে।'],
  [/^Loading trains\.$/, () => 'ট্রেনের তালিকা আসছে।'],
  [/^Opening (\S+) on (.+)\.$/, (cls, t) => `${train(t)}-এর ${cls} খুলছে।`],
  [/^Selecting (\S+)\.$/, (seat) => `${seat} আসন বাছাই করছে।`],
  [/^Not on sale yet\.$/, () => 'এখনো বিক্রি শুরু হয়নি।'],
  [/^The site did not answer\.$/, () => 'সাইটটি সাড়া দেয়নি।'],
  [/^The railway site did not answer\. Try again\.$/, () => 'রেলের সাইট সাড়া দেয়নি। আবার চেষ্টা করুন।'],
  [/^No matching seats right now\.$/, () => 'এই মুহূর্তে মিলে যাওয়া আসন নেই।'],
  [/^None of your trains has your class\.$/, () => 'আপনার বাছা ট্রেনগুলোতে ওই শ্রেণি নেই।'],
  [/^The railway site asked me to slow down\.$/, () => 'রেলের সাইট ধীরে চলতে বলেছে।'],
  [/^The railway site asked me to slow down\. Wait a few minutes, then try again\.$/, () => 'রেলের সাইট ধীরে চলতে বলেছে। কয়েক মিনিট পর আবার চেষ্টা করুন।'],
  [/^Complete the security check on the page\. I will carry on after it\.$/, () => 'রেলের পাতায় নিরাপত্তা যাচাই শেষ করুন। এরপর নিজে থেকেই চলবে।'],
  [/^Sign in on this page\. I will carry on by myself after that\.$/, () => 'রেলের পাতায় সাইন ইন করুন। এরপর নিজে থেকেই চলবে।'],
  [/^Stopped\.$/, () => 'থামানো হয়েছে।'],
  [/^Stopped because you opened another page\.$/, () => 'আপনি অন্য পাতা খোলায় থেমে গেছে।'],
  [/^Stopped because you took over on the page\.$/, () => 'আপনি নিজে হাতে নেওয়ায় থেমে গেছে।'],
  [/^Stopped because the railway tab was closed\.$/, () => 'রেলের ট্যাব বন্ধ হওয়ায় থেমে গেছে।'],
  [/^Stopped because its railway tab was closed\.$/, () => 'রেলের ট্যাব বন্ধ হওয়ায় থেমে গেছে।'],
  [/^Stopped by a restart\.$/, () => 'আবার চালু হওয়ায় থেমে গেছে।'],
  [/^Stopped by an error: (.*)$/, (e) => `সমস্যার কারণে থেমে গেছে: ${e}`],
  [/^Opening the railway site\.$/, () => 'রেলের সাইট খুলছে।'],
  [/^Reading coach (\S+), (\d+) of (\d+)\.$/, (c, a, b) => `${c} কোচ পড়ছে, ${n(b)}টির মধ্যে ${n(a)}।`],
  [/^No plan that day\. Trying (.+)\.$/, (d) => `সেদিনের বিন্যাস নেই। ${d} দেখছে।`],
  [/^Sold out on every date I checked, so the railway shows no seat plan\. Try again later\.$/, () => 'সব তারিখেই টিকিট শেষ, তাই রেল আসন বিন্যাস দেখাচ্ছে না। পরে আবার চেষ্টা করুন।'],
  [/^This train has no (\S+)\. It has (.+)\.$/, (cls, has) => `এই ট্রেনে ${cls} নেই। আছে ${has}।`],
  [/^Checking (.+) to (.+), (\d+) of (\d+)\.$/, (a, b, i, t) => `${station(a)} থেকে ${station(b)} দেখছে, ${n(t)}টির মধ্যে ${n(i)}।`],
  [/^(.+ \(\d+\)), (\S+): (.+)$/, (t, cls, seats) => `${train(t)}, ${cls}: ${seats}`],
  // Reasons a request was turned down
  [/^A booking is already running\. Stop it first\.$/, () => 'একটি বুকিং আগে থেকেই চলছে। আগে সেটি থামান।'],
  [/^Choose a train first\.$/, () => 'আগে একটি ট্রেন বাছুন।'],
  [/^Enter both stations\.$/, () => 'দুটি স্টেশনই দিন।'],
  [/^The two stations must be different\.$/, () => 'আলাদা দুটি স্টেশন বাছুন।'],
  [/^Choose a valid journey date\.$/, () => 'সঠিক যাত্রার তারিখ বাছুন।'],
  [/^That journey date has passed\.$/, () => 'ওই যাত্রার তারিখ পেরিয়ে গেছে।'],
  [/^Enter the time tickets open\.$/, () => 'টিকিট ছাড়ার সময় দিন।'],
  [/^Choose at least one class\.$/, () => 'অন্তত একটি শ্রেণি বাছুন।'],
  [/^Choose 1 to (\d+) seats\.$/, (max) => `১ থেকে ${n(max)}টি আসন বাছুন।`],
  [/^Signed in\. Go back to Rail Seat Helper to set up your booking\.$/, () => 'সাইন ইন হয়েছে। বুকিং সাজাতে রেল সিট হেলপারে ফিরে যান।'],
  // The Python agent
  [/^The agent cannot read a seat plan before the opening\.$/, () => 'টিকিট ছাড়ার আগে এজেন্ট আসন বিন্যাস পড়তে পারে না।'],
  [/^Could not reach https:\/\/eticket\.railway\.gov\.bd/, () => 'রেলের সাইটে পৌঁছানো যায়নি।'],
  [/^Timed out waiting for login on eticket\.railway\.gov\.bd$/, () => 'সময়মতো সাইন ইন হয়নি, তাই থেমে গেছে।'],
  [/^Redirected to login during search$/, () => 'রেলের সাইট আবার সাইন ইন চেয়েছে, তাই থেমে গেছে।'],
  [/^Opened live browser.*$/, () => 'ব্রাউজার জানালা খোলা হয়েছে।'],
  [/^Checking railway session \/ performing early login\.\.\.$/, () => 'রেলের সাইটে সাইন ইন দেখছে।'],
  [/^Already signed in from saved browser session\.$/, () => 'আগে থেকেই সাইন ইন করা আছে।'],
  [/^Submitted early login credentials\. .*$/, () => 'সাইন ইনের তথ্য দেওয়া হয়েছে, নিশ্চিত হওয়ার অপেক্ষায়।'],
  [/^Please sign in inside the visible browser window\.$/, () => 'খোলা ব্রাউজার জানালায় সাইন ইন করুন।'],
  [/^Early login complete and session verified\.$/, () => 'সাইন ইন হয়েছে।'],
  [/^ACTION REQUIRED: Complete the security check.*$/, () => 'খোলা ব্রাউজার জানালায় নিরাপত্তা যাচাই শেষ করুন।'],
  [/^Pre-opening session check.*$/, () => 'টিকিট ছাড়ার আগে সাইন ইন আবার দেখে নিচ্ছে।'],
  [/^Opening time reached!.*$/, () => 'টিকিট ছাড়ার সময় হয়েছে, এখন খুঁজছে।'],
  [/^Searching (.+) -> (.+) \((.+)\)$/, (a, b) => `${station(a)} থেকে ${station(b)} খুঁজছে।`],
  [/^Opening seat layout for (.+) \((\S+)\)\.\.\.$/, (t, cls) => `${train(t)}-এর ${cls} খুলছে।`],
  [/^Holding seat (\S+)\.\.\.$/, (seat) => `${seat} আসন ধরছে।`],
  [/^Seats held \((.+)\)!.*$/, (seats) => `আসন ধরা হয়েছে: ${seats}।`],
  [/^READY FOR PAYMENT: Held (.+?) on (.+?)\. .*$/, (seats, t) => `${train(t)}: ${seats}`],
  [/^No available seats found.*$/, () => 'মিলে যাওয়া খালি আসন পাওয়া যায়নি।'],
  [/^No saved railway password\..*$/, () => 'রেলের পাসওয়ার্ড সংরক্ষিত নেই। আগে bdrail config set-password চালান।'],
];

function toBangla(message: string): string {
  for (const [pattern, say] of RULES) {
    const m = pattern.exec(message);
    if (m) return say(...m.slice(1));
  }
  return message;
}

export const engineText = (locale: Locale, message = '') => (locale === 'bn' ? toBangla(message) : message);
export const isKnownEngineText = (message: string) => RULES.some(([p]) => p.test(message));

/** Whether the booking is waiting for the person, or has been told to wait. */
export function needsPerson(message = ''): 'signin' | 'check' | 'slow' | null {
  if (/security check/i.test(message)) return 'check';
  if (/^(Sign in on this page|Please sign in)/.test(message)) return 'signin';
  if (/asked me to slow down/.test(message)) return 'slow';
  return null;
}
