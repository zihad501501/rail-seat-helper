/** Bangla for each word used in a train's name. Names are built from these, so one list covers every train. */
const WORDS: Record<string, string> = {
  EXPRESS: 'এক্সপ্রেস', COMMUTER: 'কমিউটার', SHUTTLE: 'শাটল', INTERCITY: 'আন্তঃনগর', GODHULI: 'গোধূলী', PROVATI: 'প্রভাতী',
  RANGPUR: 'রংপুর', PANCHAGARH: 'পঞ্চগড়', EKOTA: 'একতা', RUPSHA: 'রূপসা', DHUMKETU: 'ধূমকেতু', SIMANTA: 'সীমান্ত', TUNGIPARA: 'টুঙ্গিপাড়া',
  PADMA: 'পদ্মা', SILKCITY: 'সিল্কসিটি', SIRAJGANJ: 'সিরাজগঞ্জ', LALMONI: 'লালমনি', KURIGRAM: 'কুড়িগ্রাম', MADHUMATI: 'মধুমতি', BARENDRA: 'বরেন্দ্র',
  DRUTOJAN: 'দ্রুতযান', NILSAGAR: 'নীলসাগর', CHITRA: 'চিত্রা', BANGLABANDHA: 'বাংলাবান্ধা', BENAPOLE: 'বেনাপোল', TITUMIR: 'তিতুমীর',
  SAGARDARI: 'সাগরদাঁড়ি', KAPOTAKSHA: 'কপোতাক্ষ', SUNDARBAN: 'সুন্দরবন', DHALARCHAR: 'ঢালারচর', KOROTOA: 'করতোয়া', DOLONCHAPA: 'দোলনচাঁপা',
  BANALATA: 'বনলতা', SONAR: 'সোনার', BANGLA: 'বাংলা', SUBORNO: 'সুবর্ণ', MAHANAGAR: 'মহানগর', MOHANAGAR: 'মহানগর', TISTA: 'তিস্তা', UPAKUL: 'উপকূল',
  PARABAT: 'পারাবত', JAYENTIKA: 'জয়ন্তিকা', PAHARIKA: 'পাহাড়িকা', UDAYAN: 'উদয়ন', AGHNIBINA: 'অগ্নিবীণা', EGAROSINDHUR: 'এগারসিন্ধুর', UPABAN: 'উপবন',
  TURNA: 'তূর্ণা', BHRAMMAPUTRA: 'ব্রহ্মপুত্র', JAMUNA: 'যমুনা', KALNI: 'কালনী', KISHORGANJ: 'কিশোরগঞ্জ', BIJOY: 'বিজয়', MOHONGANJ: 'মোহনগঞ্জ',
  JAMALPUR: 'জামালপুর', CHATTALA: 'চট্টলা', MEGHNA: 'মেঘনা', HAWR: 'হাওর', RAJSHAHI: 'রাজশাহী', CHILAHATI: 'চিলাহাটি', NARAYANGANJ: 'নারায়ণগঞ্জ',
  BURIMARI: 'বুড়িমারী', COXS: 'কক্সবাজার', BAZAR: '', PARJOTAK: 'পর্যটক', KANCHON: 'কাঞ্চন', SHAIKAT: 'সৈকত', PROBAL: 'প্রবাল',
  CHAPAINAWABGANJ: 'চাঁপাইনবাবগঞ্জ', OVIJATRI: 'অভিযাত্রী', PUNARBHABA: 'পুনর্ভবা', MALLIKA: 'মল্লিকা', GOALANDA: 'গোয়ালন্দ', RAJBARI: 'রাজবাড়ী',
  VATIAPARA: 'ভাটিয়াপাড়া', PABNA: 'পাবনা', JAHANABAD: 'জাহানাবাদ', BIKOLPO: 'বিকল্প',
};
const DIGITS = '০১২৩৪৫৬৭৮৯';
export const bnDigits = (text: string | number) => String(text).replace(/\d/g, (d) => DIGITS[Number(d)]);

export function trainNameBn(name: string): string {
  return name.toUpperCase().split(/\s+/).map((word) => {
    const [, letters, number] = /^(\D*)(\d*)$/.exec(word) ?? [null, word, ''];
    const known = letters ? WORDS[letters] : '';
    return `${known ?? letters}${number ? ` ${bnDigits(number)}` : ''}`.trim();
  }).filter(Boolean).join(' ');
}
