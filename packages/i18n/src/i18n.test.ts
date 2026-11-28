import { describe, expect, it } from 'vitest';
import { de } from './de';
import { en } from './en';
import { detectLanguage, translate } from './index';

describe('i18n', () => {
  it('has the same keys in every language', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it('has the same placeholders in every language', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(ph(de[key]), key).toEqual(ph(en[key]));
    }
  });

  it('fills placeholders', () => {
    expect(translate('de', 'game.round', { current: 2, total: 8 })).toBe('Runde 2 von 8');
  });

  it('detects languages', () => {
    expect(detectLanguage(['de-AT', 'en'])).toBe('de');
    expect(detectLanguage(['fr-FR'])).toBe('en');
  });
});
