import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { serviceWorker } from './sw-plugin';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const { version } = JSON.parse(readFileSync(`${repoRoot}/package.json`, 'utf8')) as { version: string };

export default defineConfig({
  plugins: [svelte(), serviceWorker(version)],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Relative paths so the build also works inside the Android WebView.
  base: './',
  server: { fs: { allow: [repoRoot] } },
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
});
