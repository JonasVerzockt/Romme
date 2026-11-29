// Appends the license texts of the Rust crates compiled into the Linux app
// (normal dependencies for Linux x86_64) to a notices file.
// Usage: node scripts/rust-notices.mjs [notices file]
// Default: apps/web/dist/THIRD-PARTY-NOTICES.txt (run after the web build).
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, process.argv[2] ?? 'apps/web/dist/THIRD-PARTY-NOTICES.txt');
const meta = JSON.parse(
  execFileSync(
    'cargo',
    ['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-unknown-linux-gnu'],
    { cwd: join(root, 'apps/desktop/src-tauri'), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  ),
);

const packages = new Map(meta.packages.map((p) => [p.id, p]));
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const used = new Set();
const queue = [meta.resolve.root];
while (queue.length) {
  const id = queue.pop();
  if (used.has(id)) continue;
  used.add(id);
  for (const dep of nodes.get(id)?.deps ?? []) {
    // Only what ends up in the program: no build scripts, no dev dependencies.
    if (dep.dep_kinds.some((k) => k.kind === null)) queue.push(dep.pkg);
  }
}
used.delete(meta.resolve.root);

const parts = ['', 'Rust crates in the Linux app.', ''];
for (const p of [...used].map((id) => packages.get(id)).sort((a, b) => a.name.localeCompare(b.name))) {
  const dir = dirname(p.manifest_path);
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)([-_.].*)?$/i.test(f)).sort()
    : [];
  const text = files.length
    ? files.map((f) => readFileSync(join(dir, f), 'utf8').trim()).join('\n\n')
    : `License: ${p.license ?? p.license_file ?? 'see repository'}`;
  parts.push('='.repeat(72), `${p.name}@${p.version} (${p.license ?? 'see text'})`, p.repository ?? '', '='.repeat(72), text, '');
}
appendFileSync(outFile, parts.join('\n'));
console.log(`Appended ${used.size} Rust crate notices to ${outFile}`);
