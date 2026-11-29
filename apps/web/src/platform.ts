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
    return {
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
    };
  }
  return {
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
