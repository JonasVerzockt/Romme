import { de } from './de';
import { en, type MessageKey, type Messages } from './en';
import { eo } from './eo';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { nl } from './nl';
import { pl } from './pl';
import { pt } from './pt';
import { ru } from './ru';
import { tr } from './tr';
import { uk } from './uk';

export type { MessageKey, Messages };

/**
 * Available languages, by their own name. A new language is one dictionary
 * file, one entry here and (optionally) docs/rules.<code>.md.
 * `draft`: machine-made translation nobody fluent has checked yet (4.1.0).
 */
export const LANGUAGES = {
  de: { name: 'Deutsch', messages: de, draft: false },
  en: { name: 'English', messages: en as Messages, draft: false },
  eo: { name: 'Esperanto', messages: eo, draft: true },
  es: { name: 'Español', messages: es, draft: true },
  fr: { name: 'Français', messages: fr, draft: true },
  it: { name: 'Italiano', messages: it, draft: true },
  nl: { name: 'Nederlands', messages: nl, draft: true },
  pl: { name: 'Polski', messages: pl, draft: true },
  pt: { name: 'Português', messages: pt, draft: true },
  ru: { name: 'Русский', messages: ru, draft: true },
  tr: { name: 'Türkçe', messages: tr, draft: true },
  uk: { name: 'Українська', messages: uk, draft: true },
} as const;

export type Language = keyof typeof LANGUAGES;
export const DEFAULT_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && value in LANGUAGES;
}

/** What the user picked: a language, or 'auto' = follow the device (the default since 4.1.0). */
export type LanguageChoice = Language | 'auto';

export function isLanguageChoice(value: unknown): value is LanguageChoice {
  return value === 'auto' || isLanguage(value);
}

/** The language to show for a stored choice: a picked language, else the device's, else English. */
export function resolveLanguage(choice: unknown, preferred: readonly string[]): Language {
  return isLanguage(choice) ? choice : detectLanguage(preferred);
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
