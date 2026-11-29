// Renders the public-domain "Vector-Playing-Cards" (Byron Knoll; maintained at
// https://github.com/notpeter/Vector-Playing-Cards) into small PNGs for the
// optional classic card faces. The SVG originals are ~8 MB; the PNGs at twice
// the on-screen size are a fraction of that.
//
// Usage (needs Playwright with Chromium, not a project dependency):
//   git clone --depth 1 https://github.com/notpeter/Vector-Playing-Cards.git /tmp/vpc
//   node scripts/classic-cards.cjs /tmp/vpc/cards-svg apps/web/public/cards-classic
const { readdirSync, mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error('usage: classic-cards.cjs <cards-svg dir> <output dir>');
  process.exit(2);
}
const W = 128;
const H = 184; // 2 × the app's 64 × 92 card

(async () => {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (const file of readdirSync(src).filter((f) => f.endsWith('.svg'))) {
    const svg = readFileSync(join(src, file), 'utf8');
    const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><img src="${dataUrl}" style="width:${W}px;height:${H}px;display:block"></body></html>`,
    );
    await page.waitForFunction(() => document.querySelector('img').complete);
    await page.screenshot({ path: join(out, file.replace('.svg', '.png')), omitBackground: true });
  }
  await browser.close();
})();
