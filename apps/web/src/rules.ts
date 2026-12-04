import { Marked } from 'marked';
import type { Language } from '@romme/i18n';
import rulesDe from '../../../docs/regeln.md?raw';
import rulesEn from '../../../docs/rules.en.md?raw';
import rulesEo from '../../../docs/rules.eo.md?raw';
import rulesEs from '../../../docs/rules.es.md?raw';
import rulesFr from '../../../docs/rules.fr.md?raw';
import rulesIt from '../../../docs/rules.it.md?raw';
import rulesNl from '../../../docs/rules.nl.md?raw';
import rulesPl from '../../../docs/rules.pl.md?raw';
import rulesPt from '../../../docs/rules.pt.md?raw';
import rulesRu from '../../../docs/rules.ru.md?raw';
import rulesTr from '../../../docs/rules.tr.md?raw';
import rulesUk from '../../../docs/rules.uk.md?raw';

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
  const html = (md: string) => marked.parse(stripHeader(md), { async: false });
  return {
    de: html(rulesDe),
    en: html(rulesEn),
    eo: html(rulesEo),
    es: html(rulesEs),
    fr: html(rulesFr),
    it: html(rulesIt),
    nl: html(rulesNl),
    pl: html(rulesPl),
    pt: html(rulesPt),
    ru: html(rulesRu),
    tr: html(rulesTr),
    uk: html(rulesUk),
  };
}
