/**
 * App icons (home screen / Play Store / Android launcher) drawn from the family dog picture (src/characters/mugio.svg, unchanged).
 * Run `node scripts/icons.mjs` after changing the picture; it writes the PNGs into public/icons/ and android/.
 * Uses the pre-installed Playwright browser to turn the SVG into PNGs.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BG = "#dcedf8";
const RING = "#26324f";

const dog = readFileSync(join(root, "src/characters/mugio.svg"), "utf8")
  .replace(/<\?xml[^>]*>/, "")
  .replace(/<title>[\s\S]*?<\/title>/, "");

/** the dog picture placed in a 512 box: size is the picture's width, centered */
const dogAt = (size) => {
  const x = (512 - size) / 2;
  return dog.replace("<svg ", `<svg x="${x}" y="${x + size * 0.02}" width="${size}" height="${size}" `);
};

/** full-bleed square (maskable / adaptive: the launcher cuts its own shape; the dog stays inside the safe circle) */
const square = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${BG}"/>
  ${dogAt(size)}
</svg>`;

/** rounded icon for places that show the icon as it is (browser, Play Store listing) */
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect x="8" y="8" width="496" height="496" rx="112" fill="${BG}" stroke="${RING}" stroke-width="16"/>
  ${dogAt(380)}
</svg>`;

/** adaptive icon foreground: transparent, the dog inside the middle 66% */
const foreground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${dogAt(300)}</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();

async function png(svg, px, out) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${px}" height="${px}" `)}</body></html>`,
  );
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await page.screenshot({ omitBackground: true }));
}

const web = join(root, "public/icons");
await png(rounded, 192, join(web, "icon-192.png"));
await png(rounded, 512, join(web, "icon-512.png"));
await png(square(340), 512, join(web, "maskable-512.png"));
await png(rounded, 180, join(web, "apple-touch-icon.png"));
writeFileSync(join(web, "icon.svg"), rounded);

// Android launcher icons (legacy square icons and adaptive foreground) and the splash picture
const res = join(root, "android/app/src/main/res");
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
  await png(rounded, 48 * k, join(res, `mipmap-${d}/ic_launcher.png`));
  await png(foreground, 108 * k, join(res, `mipmap-${d}/ic_launcher_foreground.png`));
  await png(foreground, 160 * k, join(res, `drawable-${d}/splash.png`));
}
// Play Store listing icon (512x512, no transparency)
await png(square(380), 512, join(root, "android/store/icon-512.png"));

await browser.close();
