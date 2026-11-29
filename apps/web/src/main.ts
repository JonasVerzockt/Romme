import { detectLanguage, isLanguage } from '@romme/i18n';
import { createDefaultStore } from '@romme/storage';
import { startApp } from '@romme/ui';
import { createPlatform, setupPlatform } from './platform';
import { rulesHtml } from './rules';

const VERSION = __APP_VERSION__;
const SOURCE_URL = 'https://github.com/JonasVerzockt/Romme';
/** Project server; can be changed in the app settings or overridden at build time. */
const DEFAULT_SERVER_URL = 'https://romme.jonasverzocktserver.de:7843';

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
    // Build-time override, e.g. VITE_ROMME_SERVER_URL=https://romme.example.de:7843
    defaultServerUrl: import.meta.env.VITE_ROMME_SERVER_URL ?? DEFAULT_SERVER_URL,
    platform: await createPlatform(),
  });
  await setupPlatform(state);
}

void main();
