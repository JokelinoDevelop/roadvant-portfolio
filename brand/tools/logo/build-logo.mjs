// Writes every logo and icon SVG. No dependencies:
//   node brand/tools/logo/build-logo.mjs
//
// The mark is "Lanes": two lanes take a bend together and draw a lowercase r.
// The wordmark outline is read from logo/roadvant-wordmark.svg (made by wordmark.py).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const brand = path.join(import.meta.dirname, "..", "..");

const INK = "#0e1530";
const PAPER = "#f2f3f5";
const BLUE = "#3d4eea";
const SKY = "#8094ff";
const WHITE = "#ffffff";
// Icon surfaces: lit (top-left) to shade (bottom-right), one step either side of BLUE.
const BLUE_LIT = "#4759f0";
const BLUE_SHADE = "#3443dc";
const INK_LIT = "#182246";

// Two optical masters on the 24 grid, cap height 18 (y 3 to 21).
// `width` is the lane, `gap` the space between lanes, `radius` the outer edge of the bend.
const MASTERS = {
  display: { width: 3.3, gap: 2.1, radius: 9.6, span: 13.3 },
  small: { width: 3.8, gap: 2.5, radius: 10.2, span: 14 },
};

const TOP = 3;
const BOTTOM = 21;
// The mass sits top-left, so the mark is set this far right of and below geometric centre.
const OPTICAL = { x: 0.3, y: 0.2 };

const round = (value, precision) => Number(value.toFixed(precision));

function lane({ left, outer, inner, cx, cy, end, bottom }, precision) {
  const n = (value) => round(value, precision);

  return [
    `M${n(left)} ${n(bottom)}V${n(cy)}`,
    `A${n(outer)} ${n(outer)} 0 0 1 ${n(cx)} ${n(cy - outer)}`,
    `H${n(end)}V${n(cy - inner)}H${n(cx)}`,
    `A${n(inner)} ${n(inner)} 0 0 0 ${n(cx - inner)} ${n(cy)}`,
    `V${n(bottom)}Z`,
  ].join("");
}

// The mark scaled by `scale`, with the centre of its bounding box at (x, y).
function mark(master, { scale = 1, x = 12, y = 12, precision = 3 } = {}) {
  const { width, gap, radius, span } = MASTERS[master];
  const left = x - (span * scale) / 2;
  const top = y - ((BOTTOM - TOP) * scale) / 2;

  const shared = {
    cx: left + radius * scale,
    cy: top + radius * scale,
    end: left + span * scale,
    bottom: top + (BOTTOM - TOP) * scale,
  };

  const second = radius - width - gap;

  return {
    outer: lane(
      {
        ...shared,
        left,
        outer: radius * scale,
        inner: (radius - width) * scale,
      },
      precision
    ),
    inner: lane(
      {
        ...shared,
        left: left + (width + gap) * scale,
        outer: second * scale,
        inner: (second - width) * scale,
      },
      precision
    ),
    width: span * scale,
    height: (BOTTOM - TOP) * scale,
  };
}

function svg(viewBox, body, label = true) {
  const aria = label ? ' role="img" aria-label="Roadvant"' : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${aria}>\n${body}\n</svg>\n`;
}

function write(relative, text) {
  const target = path.join(brand, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  // Gradient ids must be unique per file: react-native-svg can share ids between mounted SVGs.
  const id = `rv-${path.basename(relative, ".svg")}`;

  writeFileSync(
    target,
    text.replaceAll('id="g"', `id="${id}"`).replaceAll("url(#g)", `url(#${id})`)
  );
}

function paths(shape, outer, inner) {
  return `  <path d="${shape.outer}" fill="${outer}"/>\n  <path d="${shape.inner}" fill="${inner}"/>`;
}

// The mark on a 100 box. `height` is the share of the box the mark's cap height takes.
function onBox(master, height, outer, inner) {
  const scale = height / (BOTTOM - TOP);

  return paths(
    mark(master, {
      scale,
      x: 50 + OPTICAL.x * scale,
      y: 50 + OPTICAL.y * scale,
      precision: 2,
    }),
    outer,
    inner
  );
}

function gradient(from, to) {
  return `  <defs><linearGradient id="g" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`;
}

function surface(from, to, radius = 0) {
  const corner = radius ? ` rx="${radius}"` : "";

  return `${gradient(from, to)}\n  <rect width="100" height="100"${corner} fill="url(#g)"/>`;
}

// --- symbol (bare mark, 24 grid) ---
const symbol = (master) => mark(master, { x: 12 + OPTICAL.x, y: 12 });

for (const [name, master, outer, inner] of [
  ["roadvant-symbol", "display", INK, BLUE],
  ["roadvant-symbol-dark", "display", PAPER, SKY],
  ["roadvant-symbol-mono", "display", "currentColor", "currentColor"],
  ["roadvant-symbol-small", "small", INK, BLUE],
  ["roadvant-symbol-small-dark", "small", PAPER, SKY],
]) {
  write(
    `logo/${name}.svg`,
    svg("0 0 24 24", paths(symbol(master), outer, inner))
  );
}

// --- tile (app-icon shape; the corner approximates the iOS squircle) ---
write(
  "logo/roadvant-tile.svg",
  svg(
    "0 0 100 100",
    `${surface(BLUE_LIT, BLUE_SHADE, 23)}\n${onBox("display", 54, WHITE, WHITE)}`
  )
);

write(
  "logo/roadvant-tile-dark.svg",
  svg(
    "0 0 100 100",
    `${surface(INK_LIT, INK, 23)}\n${onBox("display", 54, WHITE, SKY)}`
  )
);

// --- lockup (font units: baseline 0, ascender -710) ---
const wordmark = readFileSync(
  path.join(brand, "logo/roadvant-wordmark.svg"),
  "utf-8"
);

const wordmarkPath = wordmark.match(/ d="(?<d>[^"]+)"/u).groups.d;

const wordmarkWidth = Number(
  wordmark.match(/viewBox="0 -710 (?<w>\d+) 722"/u).groups.w
);

const ASCENDER = 710;
// The mark stands 1.2 ascenders tall, centred on the ascender, one lane-pair from the wordmark.
const LOCKUP_SCALE = (ASCENDER * 1.2) / (BOTTOM - TOP);
const LOCKUP_GAP = 320;

const lockupMark = mark("display", {
  scale: LOCKUP_SCALE,
  x: -LOCKUP_GAP - (MASTERS.display.span * LOCKUP_SCALE) / 2,
  y: -ASCENDER / 2,
  precision: 0,
});

const lockupLeft = -LOCKUP_GAP - lockupMark.width;
const lockupTop = -ASCENDER / 2 - lockupMark.height / 2;

const lockupBox = [
  round(lockupLeft, 0),
  round(lockupTop, 0),
  round(wordmarkWidth - lockupLeft, 0),
  round(lockupMark.height, 0),
].join(" ");

for (const [name, ink, accent] of [
  ["roadvant-lockup", INK, BLUE],
  ["roadvant-lockup-dark", PAPER, SKY],
]) {
  write(
    `logo/${name}.svg`,
    svg(
      lockupBox,
      `  <path d="${lockupMark.outer}${wordmarkPath}" fill="${ink}"/>\n  <path d="${lockupMark.inner}" fill="${accent}"/>`
    )
  );
}

// --- icons (100 box, no label: they are exported to PNG) ---
const icon = (name, body) =>
  write(`icons/${name}.svg`, svg("0 0 100 100", body, false));

icon(
  "ios-icon",
  `${surface(BLUE_LIT, BLUE_SHADE)}\n${onBox("display", 54, WHITE, WHITE)}`
);

// iOS draws its own dark and tinted backgrounds behind a transparent icon.
icon("ios-icon-dark", onBox("display", 54, WHITE, SKY));
icon("ios-icon-tinted", onBox("display", 54, WHITE, "#b8b8b8"));

icon(
  "favicon",
  `${surface(BLUE_LIT, BLUE_SHADE, 22)}\n${onBox("small", 60, WHITE, WHITE)}`
);

// Android masks the icon to as little as a 66% circle, so the mark stays inside it.
icon("android-icon-background", surface(BLUE_LIT, BLUE_SHADE));
icon("android-icon-foreground", onBox("display", 36, WHITE, WHITE));
icon("android-icon-monochrome", onBox("display", 36, WHITE, WHITE));
icon("splash-icon", onBox("display", 62, INK, BLUE));
icon("splash-icon-dark", onBox("display", 62, PAPER, SKY));

icon(
  "web-maskable",
  `${surface(BLUE_LIT, BLUE_SHADE)}\n${onBox("display", 42, WHITE, WHITE)}`
);

console.log(`logo and icons written (lockup viewBox ${lockupBox})`);
