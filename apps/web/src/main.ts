import { detectLanguage, isLanguage } from '@romme/i18n';
import { createDefaultStore } from '@romme/storage';
import { startApp } from '@romme/ui';
import { setupPlatform } from './platform';
import { rulesHtml } from './rules';

const VERSION = __APP_VERSION__;
const SOURCE_URL = 'https://github.com/JonasVerzockt/Romme';

async function main() {
  const { store, persistent } = await createDefaultStore();
  const settings = await store.getSettings();
  const language = isLanguage(settings.language)
    ? settings.language
    : detectLanguage(navigator.languages ?? [navigator.language]);

  const state = await startApp(document.getElementById('app')!, {
    store,
    persistent,
    rulesHtml: rulesHtml(),
    version: VERSION,
    sourceUrl: SOURCE_URL,
    language,
  });
  await setupPlatform(state);
}

void main();
