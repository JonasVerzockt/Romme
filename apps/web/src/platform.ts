import type { AppState, AvailableUpdate, Platform, PlatformPush, PushRegistration } from '@romme/ui';

const b64url = (buf: ArrayBuffer | null) =>
  buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
const fromB64url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Web Push through the service worker (RFC 8030). */
function webPush(): PlatformPush | undefined {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return undefined;
  }
  return {
    kind: 'webpush',
    async subscribe(vapid): Promise<PushRegistration> {
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied');
      const reg = await navigator.serviceWorker.ready;
      const old = await reg.pushManager.getSubscription();
      // Another server's key: start over.
      const sub =
        old && b64url(old.options.applicationServerKey) === vapid
          ? old
          : await (async () => {
              await old?.unsubscribe();
              return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(vapid) });
            })();
      return { kind: 'webpush', endpoint: sub.endpoint, keys: { p256dh: b64url(sub.getKey('p256dh')), auth: b64url(sub.getKey('auth')) } };
    },
    async unsubscribe() {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) return null;
      await sub.unsubscribe();
      return sub.endpoint;
    },
  };
}

/**
 * Why Web Push is missing here. On iPhone and iPad it only works in a web app added to the
 * home screen (iOS 16.4+, https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/);
 * some browsers (e.g. DuckDuckGo on Android) have no Web Push at all.
 */
function webPushMissing(): 'ios-home-screen' | 'browser' {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone ? 'ios-home-screen' : 'browser';
}

/** UnifiedPush in the Android app (own plugin, android/app/src/main/java/…/RommePushPlugin.java). */
async function unifiedPush(): Promise<PlatformPush> {
  const { registerPlugin } = await import('@capacitor/core');
  const native = registerPlugin<{
    register(o: { vapid: string }): Promise<{ endpoint: string; p256dh: string; auth: string }>;
    unregister(): Promise<{ endpoint: string | null }>;
    takeOpenTable(): Promise<{ tableId: string | null }>;
  }>('RommePush');
  return {
    kind: 'unifiedpush',
    async subscribe(vapid) {
      try {
        const r = await native.register({ vapid });
        return { kind: 'unifiedpush', endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } };
      } catch (e) {
        const code = (e as { code?: string; message?: string }).code ?? (e as Error).message;
        throw new Error(code === 'no_distributor' || code === 'denied' ? code : 'unsupported');
      }
    },
    async unsubscribe() {
      return (await native.unregister()).endpoint;
    },
    async takeOpenTable() {
      return (await native.takeOpenTable()).tableId;
    },
  };
}

/** Alert tone and vibration in the Android app (own plugin, …/RommeAlertPlugin.java). */
async function nativeAlert(): Promise<NonNullable<Platform['alert']>> {
  const { registerPlugin } = await import('@capacitor/core');
  const native = registerPlugin<{ alert(o: { kind: string; vibrate: boolean; sound: boolean }): Promise<void> }>('RommeAlert');
  return (kind, opts) => void native.alert({ kind, ...opts }).catch(() => undefined);
}

/** True inside the Linux app (Tauri). */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Linux app (Tauri): native commands from apps/desktop/src-tauri/src/lib.rs. */
async function createLinuxPlatform(): Promise<Platform> {
  const { invoke } = await import('@tauri-apps/api/core');
  const { openUrl } = await import('@tauri-apps/plugin-opener');
  const { writeText } = await import('@tauri-apps/plugin-clipboard-manager');
  const kind = await invoke<'appimage' | 'deb' | 'rpm' | 'other'>('install_kind').catch(() => 'other' as const);

  const updates: Platform['updates'] =
    kind === 'appimage'
      ? {
          assetPattern: /\.AppImage$/,
          async install(update: AvailableUpdate) {
            const manifest = update.release.assets.find((a) => a.name === 'romme-update.json');
            if (!manifest) throw new Error('release has no update manifest');
            await invoke('install_update', { manifestUrl: manifest.url });
          },
        }
      : kind === 'deb'
        ? { assetPattern: /_amd64\.deb$/, installCommand: (f) => `sudo apt install ./${f}` }
        : kind === 'rpm'
          ? { assetPattern: /\.x86_64\.rpm$/, installCommand: (f) => `sudo dnf install ./${f}` }
          : { assetPattern: /\.AppImage$/ }; // e.g. a self-built binary: just point to the download

  return {
    kind: 'linux',
    updates,
    async openExternal(url) {
      await openUrl(url);
    },
    async copyText(text) {
      try {
        await writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    shareText: null,
    async saveJsonFile(fileName, json) {
      try {
        return await invoke<boolean>('save_json_file', { fileName, contents: json });
      } catch {
        return false;
      }
    },
  };
}

/**
 * Native glue. Uses Capacitor plugins inside the Android app, Tauri inside
 * the Linux app and the browser APIs elsewhere.
 */
export async function createPlatform(): Promise<Platform> {
  if (isTauri()) return createLinuxPlatform();
  const { Capacitor } = await import('@capacitor/core');
  if (Capacitor.isNativePlatform()) {
    const { Clipboard } = await import('@capacitor/clipboard');
    const { Share } = await import('@capacitor/share');
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    const { AppLauncher } = await import('@capacitor/app-launcher');
    return {
      kind: 'android',
      updates: { assetPattern: /\.apk$/i, obtainium: true },
      push: await unifiedPush(),
      alert: await nativeAlert(),
      async openExternal(url) {
        await AppLauncher.openUrl({ url });
      },
      async copyText(text) {
        try {
          await Clipboard.write({ string: text });
          return true;
        } catch {
          return false;
        }
      },
      async shareText(title, text) {
        try {
          await Share.share({ title, text, dialogTitle: title });
          return true;
        } catch {
          return false; // cancelled by the user
        }
      },
      async saveJsonFile(fileName, json) {
        try {
          // Write to the app cache, then let the user save or send it via the share sheet.
          const { uri } = await Filesystem.writeFile({
            path: fileName,
            data: json,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
          });
          await Share.share({ title: fileName, files: [uri], dialogTitle: fileName });
          return true;
        } catch {
          return false;
        }
      },
    };
  }
  const push = webPush();
  return {
    kind: 'web',
    updates: null, // the service worker loads new versions by itself
    push,
    pushMissing: push ? undefined : webPushMissing(),
    async openExternal(url) {
      window.open(url, '_blank', 'noopener');
    },
    async copyText(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    shareText:
      typeof navigator.share === 'function'
        ? async (title, text) => {
            try {
              await navigator.share({ title, text });
              return true;
            } catch {
              return false;
            }
          }
        : null,
    async saveJsonFile(fileName, json) {
      try {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** Hardware back button inside the Android app. */
export async function setupPlatform(state: AppState): Promise<void> {
  if (isTauri()) return;
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', () => {
    if (!state.back()) void App.minimizeApp();
  });
}
