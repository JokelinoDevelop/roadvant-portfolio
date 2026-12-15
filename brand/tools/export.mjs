// Re-exports every PNG/ICO in brand/exports from the SVG sources.
//
// Needs @resvg/resvg-js (not a repo dependency) and the Geist TTFs for the OG image:
//   npm i --prefix /tmp/rv-export @resvg/resvg-js@2.6.2
//   NODE_PATH=/tmp/rv-export/node_modules GEIST_DIR=<dir with Geist_*.ttf> node brand/tools/export.mjs
import {
  copyFileSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(
  path.join(process.env.NODE_PATH ?? ".", "noop.js")
);

const { Resvg } = require("@resvg/resvg-js");

const brand = path.join(import.meta.dirname, "..");
const geistDir = process.env.GEIST_DIR;

if (!geistDir) {
  throw new Error("Set GEIST_DIR to a folder containing the Geist TTF files.");
}

const fontFiles = readdirSync(geistDir)
  .filter((file) => file.endsWith(".ttf"))
  .map((file) => path.join(geistDir, file));

function render(source, width, height = width) {
  const svg = readFileSync(path.join(brand, source), "utf-8");

  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Geist" },
  }).render();

  if (image.width !== width || image.height !== height) {
    throw new Error(
      `${source}: rendered ${image.width}x${image.height}, expected ${width}x${height}`
    );
  }

  return image.asPng();
}

const VIEW_BOX = /viewBox="(?<box>[^"]+)"/u;

// A white halo behind the artwork: mail clients that force dark mode darken the
// card but not images, and without it the navy ink disappears.
const HALO = `<filter id="halo" filterUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><feMorphology in="SourceAlpha" operator="dilate" radius="5" result="spread"/><feGaussianBlur in="spread" stdDeviation="1.5" result="soft"/><feFlood flood-color="#fff"/><feComposite operator="in" in2="soft" result="halo"/><feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

// Centres a wide source inside a fixed canvas (keeps existing email template slots).
function renderInto(source, width, height, padding, { halo = false } = {}) {
  const svg = readFileSync(path.join(brand, source), "utf-8");
  const box = svg.match(VIEW_BOX)?.groups?.box;

  if (!box) {
    throw new Error(`${source}: missing viewBox`);
  }

  const [vx, vy, w, h] = box.split(/\s+/u).map(Number);
  const scale = Math.min((width - 2 * padding) / w, (height - 2 * padding) / h);
  const inner = svg.replace(/^<svg[^>]*>/u, "").replace(/<\/svg>\s*$/u, "");
  const x = (width - w * scale) / 2 - vx * scale;
  const y = (height - h * scale) / 2 - vy * scale;
  const art = `<g transform="translate(${x} ${y}) scale(${scale})">${inner}</g>`;

  const body = halo
    ? `<defs>${HALO}</defs><g filter="url(#halo)">${art}</g>`
    : art;

  const framed = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;

  return new Resvg(framed, { fitTo: { mode: "original" } }).render().asPng();
}

// ICO container holding PNG frames (supported by every current browser).
function ico(frames) {
  const header = Buffer.alloc(6 + 16 * frames.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = header.length;

  for (const [index, { size, png }] of frames.entries()) {
    const entry = 6 + 16 * index;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }

  return Buffer.concat([header, ...frames.map((frame) => frame.png)]);
}

const pngs = [
  ["exports/mobile/icon.png", "icons/ios-icon.svg", 1024],
  ["exports/mobile/icon-dark.png", "icons/ios-icon-dark.svg", 1024],
  ["exports/mobile/icon-tinted.png", "icons/ios-icon-tinted.svg", 1024],
  [
    "exports/mobile/android-icon-foreground.png",
    "icons/android-icon-foreground.svg",
    1024,
  ],
  [
    "exports/mobile/android-icon-background.png",
    "icons/android-icon-background.svg",
    1024,
  ],
  [
    "exports/mobile/android-icon-monochrome.png",
    "icons/android-icon-monochrome.svg",
    1024,
  ],
  ["exports/mobile/splash-icon.png", "icons/splash-icon.svg", 512],
  ["exports/mobile/splash-icon-dark.png", "icons/splash-icon-dark.svg", 512],
  ["exports/mobile/favicon.png", "icons/favicon.svg", 96],
  ["exports/web/apple-touch-icon.png", "icons/ios-icon.svg", 180],
  ["exports/web/logo192.png", "logo/roadvant-tile.svg", 192],
  ["exports/web/logo512.png", "logo/roadvant-tile.svg", 512],
  ["exports/web/maskable-512.png", "icons/web-maskable.svg", 512],
  ["exports/web/og-image.png", "social/og-image-dark.svg", 1200, 630],
];

for (const [target, source, width, height] of pngs) {
  writeFileSync(path.join(brand, target), render(source, width, height));
}

for (const [target, source, options] of [
  ["exports/email/roadvant-lockup@2x.png", "logo/roadvant-lockup.svg"],
  [
    "exports/email/roadvant-lockup-dark@2x.png",
    "logo/roadvant-lockup-dark.svg",
  ],
  // The one the emails use, served from apps/web/public.
  [
    "exports/email/roadvant-lockup-email@2x.png",
    "logo/roadvant-lockup.svg",
    { halo: true },
  ],
]) {
  writeFileSync(
    path.join(brand, target),
    renderInto(source, 516, 112, 16, options)
  );
}

writeFileSync(
  path.join(brand, "exports/web/favicon.ico"),
  ico(
    [16, 32, 48].map((size) => ({
      size,
      png: render("icons/favicon.svg", size),
    }))
  )
);

copyFileSync(
  path.join(brand, "icons/favicon.svg"),
  path.join(brand, "exports/web/favicon.svg")
);

console.log("exports written");
