// Collects the license texts of all production dependencies of the web app
// (they end up in the bundle) into apps/web/public/THIRD-PARTY-NOTICES.txt.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tree = JSON.parse(
  execFileSync('npm', ['ls', '--workspace', '@romme/web', '--omit=dev', '--all', '--json'], {
    cwd: root,
    encoding: 'utf8',
  }),
);

const found = new Map();
function walk(deps) {
  for (const [name, info] of Object.entries(deps ?? {})) {
    if (!name.startsWith('@romme/') && info.version && !found.has(`${name}@${info.version}`)) {
      found.set(`${name}@${info.version}`, name);
    }
    walk(info.dependencies);
  }
}
walk(tree.dependencies);

const parts = [
  'Third-party software used in the Rommé app.',
  'Each component is distributed under its own license, reproduced below.',
  '',
];
for (const [id, name] of [...found].sort()) {
  const dir = join(root, 'node_modules', name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const file = existsSync(dir)
    ? readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f))
    : undefined;
  const text = file ? readFileSync(join(dir, file), 'utf8').trim() : `License: ${pkg.license}`;
  parts.push('='.repeat(72), `${id} (${pkg.license})`, pkg.homepage ?? '', '='.repeat(72), text, '');
}

const out = join(root, 'apps/web/public/THIRD-PARTY-NOTICES.txt');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, parts.join('\n'));
console.log(`Wrote ${found.size} notices to ${out}`);
