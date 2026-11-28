// SPDX-License-Identifier: AGPL-3.0-only
declare const __ROMME_VERSION__: string | undefined;

/** Server version; injected at build time from the root package.json. */
export const VERSION: string = typeof __ROMME_VERSION__ === 'string' ? __ROMME_VERSION__ : 'dev';
