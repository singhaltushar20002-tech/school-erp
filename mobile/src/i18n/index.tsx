import { getLocales } from 'expo-localization';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { configureApi } from '@/lib/api';
import { KEYS, readJson, writeJson } from '@/lib/storage';

import { en, type Messages } from './en';
import { hi } from './hi';

export type Locale = 'en' | 'hi';
export const LOCALES: { code: Locale; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
];

const MESSAGES: Record<Locale, Messages> = { en, hi };

/** Fills `{name}` placeholders. */
export function fmt(template: string, vars: Record<string, string | number | null | undefined>) {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => {
    const v = vars[key];
    return v === undefined || v === null ? m : String(v);
  });
}

const MONTHS: Record<Locale, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: ['जन॰', 'फ़र॰', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुल॰', 'अग॰', 'सित॰', 'अक्टू॰', 'नव॰', 'दिस॰'],
};

const LONG_MONTHS: Record<Locale, string[]> = {
  en: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
  hi: [
    'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
    'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
  ],
};

/** `2026-12-24` or an ISO timestamp → `24 Dec 2026` (local date for timestamps). */
export function formatDate(value: string | null | undefined, locale: Locale): string {
  if (!value) return '';
  let y: number, m: number, d: number;
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (plain) {
    [y, m, d] = [Number(plain[1]), Number(plain[2]), Number(plain[3])];
  } else {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    [y, m, d] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  }
  return `${d} ${MONTHS[locale][m - 1]} ${y}`;
}

/** `2026-12` → `December 2026`. */
export function formatMonth(month: string, locale: Locale): string {
  const [y, m] = month.split('-').map(Number);
  return `${LONG_MONTHS[locale][m - 1]} ${y}`;
}

/** Paise → `₹1,25,000` (Indian grouping, paise shown only when there are any). */
export function formatMoney(minor: number): string {
  const negative = minor < 0;
  const abs = Math.abs(Math.round(minor));
  const rupees = Math.floor(abs / 100);
  const paise = abs % 100;
  const digits = String(rupees);
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${last3}` : last3;
  return `${negative ? '−' : ''}₹${grouped}${paise ? `.${String(paise).padStart(2, '0')}` : ''}`;
}

interface I18n {
  locale: Locale;
  t: Messages;
  setLocale: (locale: Locale) => void;
  date: (value: string | null | undefined) => string;
  month: (value: string) => string;
}

const I18nContext = createContext<I18n | null>(null);

function deviceLocale(): Locale {
  return getLocales()[0]?.languageCode === 'hi' ? 'hi' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(deviceLocale);

  useEffect(() => {
    readJson<Locale>(KEYS.locale).then((saved) => {
      if (saved === 'en' || saved === 'hi') setLocaleState(saved);
    });
  }, []);

  useEffect(() => {
    configureApi({ locale });
  }, [locale]);

  const value = useMemo<I18n>(
    () => ({
      locale,
      t: MESSAGES[locale],
      setLocale: (next) => {
        setLocaleState(next);
        void writeJson(KEYS.locale, next);
      },
      date: (v) => formatDate(v, locale),
      month: (v) => formatMonth(v, locale),
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n needs I18nProvider');
  return ctx;
}
