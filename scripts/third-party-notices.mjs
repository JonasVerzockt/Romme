// Collects the license texts of all production dependencies of a workspace
// (they end up in its bundle).
// Usage: node scripts/third-party-notices.mjs [workspace] [output file]
// Default: @romme/web -> apps/web/public/THIRD-PARTY-NOTICES.txt
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = process.argv[2] ?? '@romme/web';
const outFile = process.argv[3] ?? 'apps/web/public/THIRD-PARTY-NOTICES.txt';
const tree = JSON.parse(
  execFileSync('npm', ['ls', '--workspace', workspace, '--omit=dev', '--all', '--json'], {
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
  `Third-party software used in ${workspace}.`,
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

// Assets that are not npm packages (web app only).
const classic = join(root, 'apps/web/public/cards-classic/LICENSE.txt');
if (workspace === '@romme/web' && existsSync(classic)) {
  parts.push('='.repeat(72), 'Vector-Playing-Cards (public domain / WTFPL)', 'https://github.com/notpeter/Vector-Playing-Cards', '='.repeat(72), readFileSync(classic, 'utf8').trim(), '');
}

const out = join(root, outFile);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, parts.join('\n'));
console.log(`Wrote ${found.size} notices to ${out}`);
