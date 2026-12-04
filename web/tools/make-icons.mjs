/**
 * Raster icons from the one badge drawing.
 *
 * Google Search will not show `/icon.svg`. It asks for a square raster of
 * at least 48px and a multiple of 48 is what it prefers; given nothing it
 * can use, the result is the default globe next to the result.
 *
 * The source is `src/app/icon.svg` and nothing else, so the mark cannot
 * drift between the favicon and the PNGs the way it already can between
 * the favicon and `components/logo.tsx`. Re-run this after editing that
 * file:
 *
 *     node tools/make-icons.mjs
 *
 * Rendered at a high density first and then resized down, because sharp
 * rasterises an SVG at the density it is given: asking librsvg for a 96px
 * bitmap directly gives 96px of aliasing on the tag's rotated edge, where
 * rendering at ~1000px and resampling does not.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(here, "..", "src", "app", "icon.svg");
const OUT = path.join(here, "..", "public", "icons");

/**
 * Padding, as a share of the square.
 *
 * The mark is a tag rotated twelve degrees, so its corners reach further
 * than its upright bounding box suggests. Ten percent keeps those corners
 * off the edge at 96px, where a favicon is usually seen, without shrinking
 * the mark to the point where „-50%" stops being legible.
 */
const PAD = 0.1;

/** White behind the Apple icon, nothing behind the others. */
const TARGETS = [
  { file: "icon-96.png", size: 96, background: null },
  { file: "icon-192.png", size: 192, background: null },
  { file: "apple-icon-180.png", size: 180, background: "#ffffff" },
];

const svg = await readFile(SOURCE);
await mkdir(OUT, { recursive: true });

for (const { file, size, background } of TARGETS) {
  const inner = Math.round(size * (1 - PAD * 2));

  // Trimmed before it is resized, and that is the whole reason this step
  // exists rather than a plain `resize`.
  //
  // The drawing does not fill its own 24x24 viewBox: the tag sits between
  // y=4.2 and y=19.8 and is then rotated. `fit: contain` centres the
  // viewBox, so centring on it leaves the mark visibly high, with the
  // slack pushed to the bottom edge. Trimming to the ink first means the
  // padding below is the padding above.
  const mark = await sharp(svg, { density: 1200 })
    .trim()
    .resize(inner, inner, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const canvas = sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: background ?? { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });

  const out = await canvas
    .composite([{ input: mark, gravity: "center" }])
    .png({ compressionLevel: 9, palette: true })
    .toBuffer();

  await writeFile(path.join(OUT, file), out);
  const { width, height, channels } = await sharp(out).metadata();
  console.log(
    `${file.padEnd(20)} ${width}x${height}  ${channels}ch  ${out.length} bytes`,
  );
}

/**
 * And a real `/favicon.ico`, because things still ask for it by name.
 *
 * The `<link>` tags cover every browser and Google's favicon crawler, but
 * a direct request for /favicon.ico was a 404 — and that is the fallback
 * a crawler uses when it has not parsed the head, which includes more
 * tools than it should.
 *
 * ICO is a container: a six-byte header, a sixteen-byte directory entry
 * per image, then the images. Since Vista those images may be PNGs rather
 * than BMPs, so this is two of the PNGs above in a wrapper rather than a
 * second rasterisation.
 */
function icoEntry(png, size, offset) {
  const entry = Buffer.alloc(16);
  // 0 means 256 in this field; neither size here is 256, but keep the rule.
  entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
  entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
  entry.writeUInt8(0, 2); // palette size, 0 for truecolour
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // colour planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(offset, 12);
  return entry;
}

const ICO_SIZES = [32, 48];
const icoPngs = [];
for (const size of ICO_SIZES) {
  const inner = Math.round(size * (1 - PAD * 2));
  const mark = await sharp(svg, { density: 1200 })
    .trim()
    .resize(inner, inner, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  icoPngs.push(
    await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: mark, gravity: "center" }])
      .png({ compressionLevel: 9 })
      .toBuffer(),
  );
}

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // 1 = icon
header.writeUInt16LE(icoPngs.length, 4);

let offset = 6 + 16 * icoPngs.length;
const entries = icoPngs.map((png, i) => {
  const entry = icoEntry(png, ICO_SIZES[i], offset);
  offset += png.length;
  return entry;
});

const ico = Buffer.concat([header, ...entries, ...icoPngs]);
const icoPath = path.join(here, "..", "src", "app", "favicon.ico");
await writeFile(icoPath, ico);
console.log(
  `favicon.ico          ${ICO_SIZES.join("+")}  ${ico.length} bytes`,
);
