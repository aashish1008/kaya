// Generates the iOS launch images (apple-touch-startup-image) in public/splash/ and prints the
// <link> tags for index.html. Lime barbell on #0E0F11, one PNG per iPhone screen size.
// Run: node scripts/make-splash.mjs   (needs Playwright's Chromium: npx playwright install chromium)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// [css width, css height, device pixel ratio, devices]
const SIZES = [
  [320, 568, 2, 'iPhone SE (1st gen)'],
  [375, 667, 2, 'iPhone SE (2nd, 3rd gen), 8'],
  [414, 736, 3, 'iPhone 8 Plus'],
  [375, 812, 3, 'iPhone X, XS, 11 Pro, 12 mini, 13 mini'],
  [414, 896, 2, 'iPhone XR, 11'],
  [414, 896, 3, 'iPhone XS Max, 11 Pro Max'],
  [390, 844, 3, 'iPhone 12, 13, 14, 16e'],
  [428, 926, 3, 'iPhone 12 Pro Max, 13 Pro Max, 14 Plus'],
  [393, 852, 3, 'iPhone 14 Pro, 15, 15 Pro, 16'],
  [430, 932, 3, 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus'],
  [402, 874, 3, 'iPhone 16 Pro, 17, 17 Pro'],
  [420, 912, 3, 'iPhone Air'],
  [440, 956, 3, 'iPhone 16 Pro Max, 17 Pro Max'],
];

const page = (w) => `<!doctype html><html><body style="margin:0;background:#0E0F11;
  display:flex;align-items:center;justify-content:center;height:100vh">
  <svg width="${Math.round(w * 0.34)}" viewBox="64 128 384 256" xmlns="http://www.w3.org/2000/svg">
    <g fill="none" stroke="#C8F65A" stroke-width="40" stroke-linecap="round">
      <path d="M160 160v192M352 160v192M96 216v80M416 216v80M160 256h192"/>
    </g></svg></body></html>`;

mkdirSync('public/splash', { recursive: true });
const browser = await chromium.launch();
const links = [];
for (const [w, h, dpr, devices] of SIZES) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
  });
  const p = await ctx.newPage();
  await p.setContent(page(w));
  const name = `splash-${w * dpr}x${h * dpr}.png`;
  await p.screenshot({ path: `public/splash/${name}` });
  await ctx.close();
  links.push(
    `    <!-- ${devices} -->\n    <link rel="apple-touch-startup-image" href="%BASE_URL%splash/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" />`,
  );
}
await browser.close();
console.log(links.join('\n'));
