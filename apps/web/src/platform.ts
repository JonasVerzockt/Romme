import type { AppState } from '@romme/ui';

/**
 * Native glue. Only runs inside the Capacitor shell (Android);
 * in a normal browser nothing is loaded.
 */
export async function setupPlatform(state: AppState): Promise<void> {
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', () => {
    if (!state.back()) void App.minimizeApp();
  });
}
