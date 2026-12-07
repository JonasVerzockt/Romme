/// <reference types="vite/client" />
/// <reference types="svelte" />

/** Injected by Vite from the root package.json. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_ROMME_SERVER_URL?: string;
}

/** Launch Handler API (Chrome and Edge): addresses an installed web app was started with. */
interface Window {
  launchQueue?: { setConsumer(consumer: (params: { targetURL?: string }) => void): void };
}
