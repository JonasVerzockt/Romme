/// <reference types="vite/client" />
/// <reference types="svelte" />

/** Injected by Vite from the root package.json. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_ROMME_SERVER_URL?: string;
}
