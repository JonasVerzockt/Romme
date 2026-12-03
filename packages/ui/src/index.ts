import { mount } from 'svelte';
import App from './App.svelte';
import { AppState, type AppConfig } from './state.svelte';
import './styles.css';

export { AppState };
export { compareCompat, MIN_SERVER_VERSION, type Compat } from './compat';
export type { AppConfig, Platform, PlatformPush, PlatformUpdates, PushRegistration, Screen } from './state.svelte';
export type { AvailableUpdate } from '@romme/updates';

/**
 * Mounts the app and returns its state. The host (web or Android shell)
 * can call `state.back()` for the hardware back button.
 */
export async function startApp(target: HTMLElement, config: AppConfig): Promise<AppState> {
  const state = new AppState(config);
  document.documentElement.lang = config.language;
  await state.load();
  mount(App, { target, props: { app: state } });
  return state;
}
