import { Marked } from 'marked';
import type { Language } from '@romme/i18n';
import rulesDe from '../../../docs/regeln.md?raw';
import rulesEn from '../../../docs/rules.en.md?raw';

/**
 * The rulebook is bundled from docs/ so the app always shows
 * the same text as the repository.
 */
const marked = new Marked({
  renderer: {
    // Links to other repository documents do not exist inside the app.
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (/^https?:\/\//.test(href)) {
        return `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
      }
      return text;
    },
  },
});

/** Removes the document header block (language links, draft status). */
function stripHeader(md: string): string {
  return md.replace(/^(#[^\n]*\n)\s*(>[^\n]*\n)+/, '$1');
}

export function rulesHtml(): Record<Language, string> {
  return {
    de: marked.parse(stripHeader(rulesDe), { async: false }),
    en: marked.parse(stripHeader(rulesEn), { async: false }),
  };
}
