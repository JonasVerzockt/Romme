// Writes romme-update.json for the Linux app's updater (Tauri format).
// Each release carries its own manifest; the app picks the release by
// channel (see packages/updates) and passes that release's manifest URL
// to the updater, which verifies the AppImage signature before installing.
//
// Usage: node scripts/update-manifest.mjs <version> <AppImage> <AppImage.sig> <download base URL> <out file>
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const [version, appImage, sigFile, baseUrl, out] = process.argv.slice(2);
if (!version || !appImage || !sigFile || !baseUrl || !out) {
  console.error('usage: update-manifest.mjs <version> <AppImage> <AppImage.sig> <download base URL> <out file>');
  process.exit(2);
}
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version: ${version}`);

const manifest = {
  version,
  notes: `Rommé ${version}`,
  pub_date: new Date().toISOString(),
  platforms: {
    'linux-x86_64': {
      signature: readFileSync(sigFile, 'utf8').trim(),
      url: `${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(basename(appImage))}`,
    },
  },
};
writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${out}: ${manifest.platforms['linux-x86_64'].url}`);
