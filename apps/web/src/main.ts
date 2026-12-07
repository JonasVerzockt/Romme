import { isLanguageChoice, resolveLanguage } from '@romme/i18n';
import { createDefaultStore } from '@romme/storage';
import { startApp } from '@romme/ui';
import { createPlatform, setupPlatform } from './platform';
import { rulesHtml } from './rules';

const VERSION = __APP_VERSION__;
const SOURCE_URL = 'https://github.com/JonasVerzockt/Romme';
/** Project server; can be changed in the app settings or overridden at build time. */
const DEFAULT_SERVER_URL = 'https://romme.jonasverzocktserver.de:7843';
/** Screens the shortcuts in manifest.webmanifest open (…/?go=NAME). */
const LAUNCH_SCREENS: Record<string, 'setup' | 'playSetup' | 'online' | 'rules' | undefined> = {
  setup: 'setup',
  play: 'playSetup',
  online: 'online',
  rules: 'rules',
};

/**
 * When the web app is served by a Rommé server (PWA), that server is the
 * natural default: same address for app and API.
 */
async function sameOriginServer(): Promise<string | null> {
  if (!/^https?:$/.test(location.protocol)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2000);
  try {
    const res = await fetch(new URL('/api/v1/info', location.origin), { signal: ctrl.signal });
    if (!res.ok) return null;
    const info = (await res.json()) as { name?: string };
    return info.name === 'romme-server' ? location.origin : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Offline support for the web version; tells the UI when a new version was loaded. */
function registerServiceWorker(onUpdate: () => void) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) onUpdate();
  });
  void navigator.serviceWorker.register('./sw.js').catch(() => {});
}

/** Hides the start screen once the app is ready, after at least 1.2 s so it can be seen. */
const splashShown = Date.now();
function hideSplash(): void {
  const el = document.getElementById('splash');
  if (!el) return;
  setTimeout(() => {
    el.classList.add('gone');
    setTimeout(() => el.remove(), 450);
  }, Math.max(0, 1200 - (Date.now() - splashShown)));
}

async function main() {
  const { store, persistent } = await createDefaultStore();
  const settings = await store.getSettings();
  // 4.1.0: no stored choice (or 'auto') follows the device language, else English.
  const languageChoice = isLanguageChoice(settings.language) ? settings.language : 'auto';
  const language = resolveLanguage(languageChoice, navigator.languages ?? [navigator.language]);

  const platform = await createPlatform();
  // Register the service worker right away rather than after start-up, so that tools such as
  // PWABuilder that look for it shortly after loading the page find it. The UI only exists
  // later; an update found before then is passed on once it does.
  let updateFound = false;
  let onUpdate = () => {
    updateFound = true;
  };
  if (platform.kind === 'web') registerServiceWorker(() => onUpdate());
  const ownServer = platform.kind === 'web' ? await sameOriginServer() : null;

  const state = await startApp(document.getElementById('app')!, {
    store,
    persistent,
    rulesHtml: rulesHtml(),
    version: VERSION,
    sourceUrl: SOURCE_URL,
    language,
    languageChoice,
    // Build-time override, e.g. VITE_ROMME_SERVER_URL=https://romme.example.de:7843
    defaultServerUrl: ownServer ?? import.meta.env.VITE_ROMME_SERVER_URL ?? DEFAULT_SERVER_URL,
    platform,
  });
  await setupPlatform(state);
  hideSplash();
  /** Goes to the place a launch address asks for; true if it asked for one. */
  const handleLaunch = (url: URL): boolean => {
    // Opened from a scanned join QR code (…/?join=CODE): go straight to joining.
    const params = url.searchParams;
    const join = params.get('join');
    // Opened from an online table invite (…/?table=CODE): go to online play and take the seat.
    const table = params.get('table');
    // Opened from a tapped notification (…/?open=TABLE_ID, 3.4).
    const open = params.get('open');
    // Opened from a shortcut of the installed web app (…/?go=play).
    const go = LAUNCH_SCREENS[params.get('go') ?? ''];
    if (join) state.go({ name: 'join', code: join });
    else if (table) {
      // Without an account on this server, the link is probably meant for a player of a partner
      // server: explain how to open it in their own app (3.6.0).
      const link = `${location.origin}/?table=${encodeURIComponent(table)}`;
      if (platform.kind === 'web' && !state.account) state.go({ name: 'tableLink', code: table, link });
      // Signed in on another server: join from there (with a pass of that server).
      else if (platform.kind === 'web' && new URL(state.account!.serverUrl).origin !== location.origin) state.go({ name: 'join', code: link });
      else state.go({ name: 'online', code: table });
    }
    else if (open) state.openTableFromNotification(open);
    else if (go) state.go({ name: go });
    else return false;
    return true;
  };
  const startHref = location.href;
  if (handleLaunch(new URL(startHref))) history.replaceState(null, '', location.pathname);
  // Installed web app started again while it is open (shortcut, invite link): the manifest's
  // launch_handler brings this window to the front and hands the address over here
  // (Chrome and Edge only). The first hand-over is the start address handled above.
  let firstLaunch = true;
  window.launchQueue?.setConsumer((launch) => {
    const first = firstLaunch;
    firstLaunch = false;
    if (!launch.targetURL || (first && launch.targetURL === startHref)) return;
    handleLaunch(new URL(launch.targetURL));
  });
  // Notification tapped while the web app is open (service worker message).
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    const d = e.data as { romme?: string; tableId?: string } | null;
    if (d?.romme === 'open') state.openTableFromNotification(d.tableId);
  });
  // Android app: a tapped notification (now, and whenever the app comes back).
  if (platform.push?.takeOpenTable) {
    const take = () => void platform.push!.takeOpenTable!().then((id) => state.openTableFromNotification(id));
    take();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && take());
  }
  onUpdate = () => (state.webUpdateReady = true);
  if (updateFound) onUpdate();
  // Android and Linux app: look for a newer version (at most once a day).
  void state.checkForUpdates();
}

void main();
