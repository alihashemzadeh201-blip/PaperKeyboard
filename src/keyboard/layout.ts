export type KeyboardLang = 'fa' | 'en';

export type KeyKind =
  | 'char'
  | 'space'
  | 'backspace'
  | 'enter'
  | 'shift'
  | 'caps'
  | 'tab'
  | 'lang'
  | 'zwnj'
  | 'left'
  | 'right'
  | 'clear';

export interface KeyDef {
  id: string;
  row: number;
  /** Normalized X inside the 4-marker bounding quad [0..1] */
  x: number;
  /** Normalized Y inside the 4-marker bounding quad [0..1] */
  y: number;
  /** Normalized width inside the 4-marker bounding quad [0..1] */
  w: number;
  /** Normalized height inside the 4-marker bounding quad [0..1] */
  h: number;
  en: string;
  enShift: string;
  fa: string;
  faShift: string;
  kind: KeyKind;
  labelFa?: string;
  labelEn?: string;
}

/**
 * Physical A4 landscape sheet dimensions in millimeters.
 * The 4 fiducial corner marker centers define the homography quad [0..1, 0..1].
 */
export const SHEET = {
  widthMm: 297,
  heightMm: 210,
  markerMarginMm: 18,
  markerSizeMm: 20,
  get quadX() {
    return this.markerMarginMm;
  },
  get quadY() {
    return this.markerMarginMm;
  },
  get quadW() {
    return this.widthMm - this.markerMarginMm * 2;
  },
  get quadH() {
    return this.heightMm - this.markerMarginMm * 2;
  },
};

export interface SheetMarkerCenter {
  id: 'tl' | 'tr' | 'br' | 'bl';
  xMm: number;
  yMm: number;
}

export const SHEET_MARKERS: SheetMarkerCenter[] = [
  { id: 'tl', xMm: SHEET.markerMarginMm, yMm: SHEET.markerMarginMm },
  { id: 'tr', xMm: SHEET.widthMm - SHEET.markerMarginMm, yMm: SHEET.markerMarginMm },
  { id: 'br', xMm: SHEET.widthMm - SHEET.markerMarginMm, yMm: SHEET.heightMm - SHEET.markerMarginMm },
  { id: 'bl', xMm: SHEET.markerMarginMm, yMm: SHEET.heightMm - SHEET.markerMarginMm },
];

/** Convert a normalized quad coordinate [0..1] to sheet mm coordinates */
export function quadToMm(nx: number, ny: number): { x: number; y: number } {
  return {
    x: SHEET.quadX + nx * SHEET.quadW,
    y: SHEET.quadY + ny * SHEET.quadH,
  };
}

interface RawKey {
  id: string;
  units: number;
  en: string;
  enShift?: string;
  fa: string;
  faShift?: string;
  kind?: KeyKind;
  labelFa?: string;
  labelEn?: string;
}

const RAW_ROWS: RawKey[][] = [
  [
    { id: 'backtick', units: 1, en: '`', enShift: '~', fa: '÷', faShift: '×' },
    { id: '1', units: 1, en: '1', enShift: '!', fa: '۱', faShift: '!' },
    { id: '2', units: 1, en: '2', enShift: '@', fa: '۲', faShift: '٬' },
    { id: '3', units: 1, en: '3', enShift: '#', fa: '۳', faShift: '٫' },
    { id: '4', units: 1, en: '4', enShift: '$', fa: '۴', faShift: '﷼' },
    { id: '5', units: 1, en: '5', enShift: '%', fa: '۵', faShift: '٪' },
    { id: '6', units: 1, en: '6', enShift: '^', fa: '۶', faShift: '×' },
    { id: '7', units: 1, en: '7', enShift: '&', fa: '۷', faShift: '،' },
    { id: '8', units: 1, en: '8', enShift: '*', fa: '۸', faShift: '*' },
    { id: '9', units: 1, en: '9', enShift: '(', fa: '۹', faShift: ')' },
    { id: '0', units: 1, en: '0', enShift: ')', fa: '۰', faShift: '(' },
    { id: 'minus', units: 1, en: '-', enShift: '_', fa: '-', faShift: 'ـ' },
    { id: 'equal', units: 1, en: '=', enShift: '+', fa: '=', faShift: '+' },
    { id: 'backspace', units: 2, en: '', fa: '', kind: 'backspace', labelFa: 'حذف ⌫', labelEn: 'Bksp ⌫' },
  ],
  [
    { id: 'tab', units: 1.5, en: '\t', fa: '\t', kind: 'tab', labelFa: 'Tab', labelEn: 'Tab' },
    { id: 'q', units: 1, en: 'q', enShift: 'Q', fa: 'ض', faShift: 'ْ' },
    { id: 'w', units: 1, en: 'w', enShift: 'W', fa: 'ص', faShift: 'ٌ' },
    { id: 'e', units: 1, en: 'e', enShift: 'E', fa: 'ث', faShift: 'ٍ' },
    { id: 'r', units: 1, en: 'r', enShift: 'R', fa: 'ق', faShift: 'ً' },
    { id: 't', units: 1, en: 't', enShift: 'T', fa: 'ف', faShift: 'ُ' },
    { id: 'y', units: 1, en: 'y', enShift: 'Y', fa: 'غ', faShift: 'ِ' },
    { id: 'u', units: 1, en: 'u', enShift: 'U', fa: 'ع', faShift: 'َ' },
    { id: 'i', units: 1, en: 'i', enShift: 'I', fa: 'ه', faShift: 'ّ' },
    { id: 'o', units: 1, en: 'o', enShift: 'O', fa: 'خ', faShift: ']' },
    { id: 'p', units: 1, en: 'p', enShift: 'P', fa: 'ح', faShift: '[' },
    { id: 'lbracket', units: 1, en: '[', enShift: '{', fa: 'ج', faShift: '}' },
    { id: 'rbracket', units: 1, en: ']', enShift: '}', fa: 'چ', faShift: '{' },
    { id: 'backslash', units: 1.5, en: '\\', enShift: '|', fa: 'پ', faShift: '|' },
  ],
  [
    { id: 'caps', units: 1.8, en: '', fa: '', kind: 'caps', labelFa: 'Caps', labelEn: 'Caps' },
    { id: 'a', units: 1, en: 'a', enShift: 'A', fa: 'ش', faShift: 'ؤ' },
    { id: 's', units: 1, en: 's', enShift: 'S', fa: 'س', faShift: 'ئ' },
    { id: 'd', units: 1, en: 'd', enShift: 'D', fa: 'ی', faShift: 'ي' },
    { id: 'f', units: 1, en: 'f', enShift: 'F', fa: 'ب', faShift: 'إ' },
    { id: 'g', units: 1, en: 'g', enShift: 'G', fa: 'ل', faShift: 'أ' },
    { id: 'h', units: 1, en: 'h', enShift: 'H', fa: 'ا', faShift: 'آ' },
    { id: 'j', units: 1, en: 'j', enShift: 'J', fa: 'ت', faShift: 'ة' },
    { id: 'k', units: 1, en: 'k', enShift: 'K', fa: 'ن', faShift: '»' },
    { id: 'l', units: 1, en: 'l', enShift: 'L', fa: 'م', faShift: '«' },
    { id: 'semicolon', units: 1, en: ';', enShift: ':', fa: 'ک', faShift: ':' },
    { id: 'quote', units: 1, en: "'", enShift: '"', fa: 'گ', faShift: '"' },
    { id: 'enter', units: 2.2, en: '\n', fa: '\n', kind: 'enter', labelFa: 'Enter ↵', labelEn: 'Enter ↵' },
  ],
  [
    { id: 'shift_l', units: 2.2, en: '', fa: '', kind: 'shift', labelFa: 'Shift', labelEn: 'Shift' },
    { id: 'z', units: 1, en: 'z', enShift: 'Z', fa: 'ظ', faShift: 'ك' },
    { id: 'x', units: 1, en: 'x', enShift: 'X', fa: 'ط', faShift: 'ٓ' },
    { id: 'c', units: 1, en: 'c', enShift: 'C', fa: 'ز', faShift: 'ژ' },
    { id: 'v', units: 1, en: 'v', enShift: 'V', fa: 'ر', faShift: 'ٰ' },
    { id: 'b', units: 1, en: 'b', enShift: 'B', fa: 'ذ', faShift: '‌' },
    { id: 'n', units: 1, en: 'n', enShift: 'N', fa: 'د', faShift: 'ٔ' },
    { id: 'm', units: 1, en: 'm', enShift: 'M', fa: 'ئ', faShift: 'ء' },
    { id: 'comma', units: 1, en: ',', enShift: '<', fa: 'و', faShift: '،' },
    { id: 'period', units: 1, en: '.', enShift: '>', fa: '.', faShift: '؛' },
    { id: 'slash', units: 1, en: '/', enShift: '?', fa: '/', faShift: '؟' },
    { id: 'shift_r', units: 2.8, en: '', fa: '', kind: 'shift', labelFa: 'Shift', labelEn: 'Shift' },
  ],
  [
    { id: 'lang', units: 1.9, en: '', fa: '', kind: 'lang', labelFa: 'EN / فا', labelEn: 'فا / EN' },
    { id: 'zwnj', units: 1.7, en: ' ', fa: '\u200C', kind: 'zwnj', labelFa: 'نیم‌فاصله', labelEn: 'ZWNJ' },
    { id: 'space', units: 6.8, en: ' ', fa: ' ', kind: 'space', labelFa: 'فاصله (Space)', labelEn: 'Space' },
    { id: 'left', units: 1.3, en: '', fa: '', kind: 'left', labelFa: '→', labelEn: '←' },
    { id: 'right', units: 1.3, en: '', fa: '', kind: 'right', labelFa: '←', labelEn: '→' },
    { id: 'clear', units: 2.0, en: '', fa: '', kind: 'clear', labelFa: 'پاک کردن', labelEn: 'Clear' },
  ],
];

const AREA_X = 0.032;
const AREA_W = 0.936;
const AREA_Y = 0.13;
const AREA_H = 0.81;
const GAP_X = 0.008;
const GAP_Y = 0.018;
const TOTAL_UNITS = 15;

export const KEYBOARD_KEYS: KeyDef[] = (() => {
  const keys: KeyDef[] = [];
  const rowCount = RAW_ROWS.length;
  const rowH = (AREA_H - GAP_Y * (rowCount - 1)) / rowCount;

  RAW_ROWS.forEach((row, rIdx) => {
    const y = AREA_Y + rIdx * (rowH + GAP_Y);
    const totalGaps = GAP_X * (row.length - 1);
    const unitW = (AREA_W - totalGaps) / TOTAL_UNITS;
    let cursorX = AREA_X;

    for (const raw of row) {
      const w = raw.units * unitW;
      keys.push({
        id: raw.id,
        row: rIdx,
        x: cursorX,
        y,
        w,
        h: rowH,
        en: raw.en,
        enShift: raw.enShift ?? raw.en.toUpperCase(),
        fa: raw.fa,
        faShift: raw.faShift ?? raw.fa,
        kind: raw.kind ?? 'char',
        labelFa: raw.labelFa,
        labelEn: raw.labelEn,
      });
      cursorX += w + GAP_X;
    }
  });

  return keys;
})();

/** Find which key contains a normalized quad coordinate (nx, ny) */
export function hitTestKey(nx: number, ny: number): KeyDef | null {
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
  for (const key of KEYBOARD_KEYS) {
    if (nx >= key.x && nx <= key.x + key.w && ny >= key.y && ny <= key.y + key.h) {
      return key;
    }
  }
  return null;
}

export function getKeyDisplayLabel(
  key: KeyDef,
  lang: KeyboardLang,
  shifted: boolean,
  caps: boolean,
): string {
  if (key.kind !== 'char') {
    return (lang === 'fa' ? key.labelFa : key.labelEn) ?? key.id;
  }
  if (lang === 'fa') {
    return shifted ? key.faShift : key.fa;
  }
  const isLetter = /^[a-z]$/.test(key.en);
  const useUpper = isLetter ? shifted !== caps : shifted;
  return useUpper ? key.enShift : key.en;
}
