import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Writes dist/sw.js after the build: a small service worker that caches all
 * built files so the web app works offline. No third-party library needed.
 * API calls (/api/…) and /health always go to the network.
 * Also shows notifications (Web Push, phase 3.4): the message holds only the
 * kind, the table and a name; the text is written here in the device language.
 */
export function serviceWorker(version: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'romme-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir.startsWith('/') ? config.build.outDir : join(config.root, config.build.outDir);
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else files.push(relative(outDir, full).split('\\').join('/'));
        }
      };
      walk(outDir);
      // Optional classic card faces are cached only once they are used; the screenshots are only
      // for the browser's install dialog (manifest.webmanifest) and never cached.
      const assets = files
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !f.startsWith('cards-classic/') && !f.startsWith('screenshots/'))
        .sort();
      const hash = createHash('sha256');
      for (const f of assets) hash.update(f).update(readFileSync(join(outDir, f)));
      const cache = `romme-${version}-${hash.digest('hex').slice(0, 12)}`;
      const list = JSON.stringify(['./', ...assets.map((f) => `./${f}`)], null, 2);
      writeFileSync(
        join(outDir, 'sw.js'),
        `// Generated at build time – do not edit.
const CACHE = ${JSON.stringify(cache)};
const ASSETS = ${list};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('romme-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;
  if (req.mode === 'navigate') {
    // Online: fresh page; offline: the cached one.
    event.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }
  if (url.pathname.includes('/cards-classic/')) {
    // Loaded on demand (setting "classic cards"), then kept for offline use.
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});

const TEXTS = {
  de: {
    turn: (n) => 'Du bist am Zug (Tisch von ' + n + ')',
    started: (n) => 'Die Partie hat begonnen (Tisch von ' + n + ')',
    finished: (n) => 'Die Partie ist zu Ende (Tisch von ' + n + ')',
    warn: (n) => 'Nur noch 1 Stunde für deinen Zug (Tisch von ' + n + ')',
    invite: (n) => n + ' lädt dich an den Tisch ein',
    match: () => 'Partie gefunden – jetzt annehmen',
  },
  en: {
    turn: (n) => "It's your turn (" + n + "'s table)",
    started: (n) => 'The game has started (' + n + "'s table)",
    finished: (n) => 'The game is over (' + n + "'s table)",
    warn: (n) => 'Only 1 hour left for your turn (' + n + "'s table)",
    invite: (n) => n + ' invites you to their table',
    match: () => 'Game found – accept it now',
  },
};

self.addEventListener('push', (event) => {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch {
    data = null;
  }
  if (!data || typeof data.kind !== 'string') return;
  const lang = (self.navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en';
  const text = TEXTS[lang][data.kind];
  if (!text) return;
  event.waitUntil(
    self.registration.showNotification('Rommé', {
      body: text(String(data.name || '').slice(0, 40)),
      tag: 'romme-' + data.tableId,
      icon: './icons/icon-192.png',
      data: { tableId: data.tableId },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tableId = event.notification.data && event.notification.data.tableId;
  const url = './?open=' + encodeURIComponent(tableId || '');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.postMessage({ romme: 'open', tableId });
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
`,
      );
    },
  };
}
