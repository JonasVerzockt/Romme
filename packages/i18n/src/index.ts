import { de } from './de';
import { en, type MessageKey, type Messages } from './en';

export type { MessageKey, Messages };

/**
 * Available languages. More languages are added later by adding one
 * dictionary file and one entry here.
 */
export const LANGUAGES = {
  de: { name: 'Deutsch', messages: de },
  en: { name: 'English', messages: en as Messages },
} as const;

export type Language = keyof typeof LANGUAGES;
export const DEFAULT_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && value in LANGUAGES;
}

/** Picks the first supported language from a list such as navigator.languages. */
export function detectLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return DEFAULT_LANGUAGE;
}

export type Params = Record<string, string | number>;

/** Translates a key and fills {placeholders}. Falls back to English. */
export function translate(lang: Language, key: MessageKey, params?: Params): string {
  const text = LANGUAGES[lang].messages[key] ?? en[key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}
