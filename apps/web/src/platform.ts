import type { AppState, Platform } from '@romme/ui';

/**
 * Native glue. Uses Capacitor plugins inside the Android app and
 * the browser APIs elsewhere.
 */
export async function createPlatform(): Promise<Platform> {
  const { Capacitor } = await import('@capacitor/core');
  if (Capacitor.isNativePlatform()) {
    const { Clipboard } = await import('@capacitor/clipboard');
    const { Share } = await import('@capacitor/share');
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    const { AppLauncher } = await import('@capacitor/app-launcher');
    return {
      kind: 'android',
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
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', () => {
    if (!state.back()) void App.minimizeApp();
  });
}
