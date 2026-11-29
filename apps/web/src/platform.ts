import type { AppState, AvailableUpdate, Platform } from '@romme/ui';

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
  return {
    kind: 'web',
    updates: null, // the service worker loads new versions by itself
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
