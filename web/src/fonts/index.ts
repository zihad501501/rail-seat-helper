import localFont from 'next/font/local';

export const geist = localFont({ src: './Geist-Variable.woff2', weight: '100 900', variable: '--font-geist', display: 'swap', adjustFontFallback: 'Arial' });
/** Bangla only. Latin letters and digits always come from Geist. */
export const anek = localFont({
  src: './anek-bangla-bengali-wght-normal.woff2', weight: '100 800', variable: '--font-anek', display: 'swap', preload: false, adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+20F0,U+25CC,U+A8F1' }],
});
/** Headlines and figures. It can widen, which sets them apart from the text without a second colour or weight. */
export const archivo = localFont({ src: './Archivo-Variable.woff2', weight: '100 900', variable: '--font-archivo', display: 'swap', adjustFontFallback: 'Arial', declarations: [{ prop: 'font-stretch', value: '62% 125%' }] });
