import { describe, expect, it } from 'vitest';
import { en } from './en';
import { detectLanguage, LANGUAGES, resolveLanguage, translate, type Language } from './index';

const all = Object.keys(LANGUAGES) as Language[];

describe('i18n', () => {
  it('has the same keys in every language', () => {
    for (const lang of all) expect(Object.keys(LANGUAGES[lang].messages).sort(), lang).toEqual(Object.keys(en).sort());
  });

  it('has the same placeholders in every language', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const lang of all) {
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(ph(LANGUAGES[lang].messages[key]), `${lang} ${key}`).toEqual(ph(en[key]));
      }
    }
  });

  it('really translates every language (not mostly English left over)', () => {
    const keys = Object.keys(en) as (keyof typeof en)[];
    for (const lang of all.filter((l) => l !== 'en')) {
      const same = keys.filter((k) => LANGUAGES[lang].messages[k] === en[k]).length;
      expect(same / keys.length, lang).toBeLessThan(0.15);
    }
  });

  it('fills placeholders', () => {
    expect(translate('de', 'game.round', { current: 2, total: 8 })).toBe('Runde 2 von 8');
  });

  it('detects languages; unsupported ones fall back to English', () => {
    expect(detectLanguage(['de-AT', 'en'])).toBe('de');
    expect(detectLanguage(['fr-FR'])).toBe('fr');
    expect(detectLanguage(['uk-UA', 'en'])).toBe('uk');
    expect(detectLanguage(['ja-JP', 'es'])).toBe('es');
    expect(detectLanguage(['pt-BR'])).toBe('pt');
    expect(detectLanguage(['tr-TR', 'de'])).toBe('tr');
    expect(detectLanguage(['ja-JP'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });

  it('follows the device for "auto" (4.1.0), a picked language stays', () => {
    expect(resolveLanguage('auto', ['it-IT'])).toBe('it');
    expect(resolveLanguage(undefined, ['zh-CN'])).toBe('en');
    expect(resolveLanguage('de', ['it-IT'])).toBe('de');
  });
});
