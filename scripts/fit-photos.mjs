// Prepares product photos for the store.
//
//   node scripts/fit-photos.mjs "<folder with your photos>" ["<output folder>"]
//
// For every photo (.jpg, .jpeg, .png, .webp) it:
//   1. turns a plain light backdrop (white, off-white or light grey) into pure white,
//   2. cuts away the empty white border around the shoe,
//   3. places the shoe in the middle of a white 1200 x 900 picture (the 4:3 shape
//      the store uses), with a small margin,
//   4. saves a lighter file (usually 50 to 150 KB instead of 2 MB).
//
// If a photo's backdrop is not a plain light colour (a coloured or dark wall, a floor,
// a busy scene), the plain method leaves it alone and the line says so. For those, add
//   --ai        an AI model cuts the shoe out and puts it on white (only for those photos)
//   --ai-all    use the AI for every photo (slower)
//   --model=small   a faster, rougher AI model (the default is medium)
// The AI needs one extra package. The script tells you how to install it.
// To skip all background changes, add  --keep-background
//
// Your original photos are never changed. The new ones go into a folder called
// "fixed" (inside your photo folder) unless you give another output folder.
// Upload the new files to Supabase Storage with the SAME names to replace the old ones.
//

import fs from "node:fs/promises";
import path from "node:path";

let sharp;
let whitenBackdrop;
try {
  sharp = (await import("sharp")).default;
  ({ whitenBackdrop } = await import("./whiten-backdrop.mjs"));
} catch {
  console.error(
    'The "sharp" package is not installed. Run:  npm install --no-save sharp',
  );
  process.exit(1);
}
const { loadAi, removeBackgroundWithAi } =
  await import("./remove-background-ai.mjs");

const WIDTH = 1200;
const HEIGHT = 900;
const MARGIN = 0.06; // space left around the shoe, as a share of the picture
const THRESHOLD = 25; // how close to white counts as "empty" (0 to 255)
const QUALITY = 82;

const flags = process.argv.slice(2).filter((a) => a.startsWith("--"));
const [inputArg, outputArg] = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"));
const KEEP_BACKGROUND = flags.includes("--keep-background");
const USE_AI_ALL = flags.includes("--ai-all");
const USE_AI = flags.includes("--ai") || USE_AI_ALL;
const MODEL =
  flags.find((f) => f.startsWith("--model="))?.slice("--model=".length) ??
  "medium";
if (!inputArg) {
  console.error(
    'Usage:  node scripts/fit-photos.mjs "<photo folder>" ["<output folder>"]',
  );
  process.exit(1);
}

if (!["small", "medium"].includes(MODEL)) {
  console.error("--model must be small or medium");
  process.exit(1);
}
if (USE_AI && !KEEP_BACKGROUND) {
  try {
    await loadAi();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

const inputDir = path.resolve(inputArg);
const outputDir = path.resolve(outputArg ?? path.join(inputDir, "fixed"));

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

async function fitPhoto(file) {
  const source = path.join(inputDir, file);
  const extension = path.extname(file).toLowerCase();

  // Put transparent parts on white, and respect the camera's rotation.
  // Very large photos are made smaller first: the result is only 1200 pixels wide anyway.
  let flat = await sharp(source, { failOn: "none" })
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize({
      width: 2400,
      height: 2400,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toBuffer();

  // A plain light backdrop becomes pure white
  let note = "";
  if (!KEEP_BACKGROUND) {
    const plain = USE_AI_ALL ? null : await whitenBackdrop(flat);
    if (plain) {
      flat = plain.buffer;
      note = plain.note;
    }
    // The AI is used when asked for every photo, or for the photos the plain method skipped
    if (USE_AI && (USE_AI_ALL || !plain.whitened)) {
      const ai = await removeBackgroundWithAi(flat, { model: MODEL });
      flat = ai.buffer;
      note = ai.note;
    }
  }

  // Cut the empty border. If the photo has nothing to cut, keep it whole.
  let trimmed = flat;
  try {
    trimmed = await sharp(flat)
      .trim({ background: "#ffffff", threshold: THRESHOLD })
      .toBuffer();
  } catch {
    trimmed = flat;
  }

  const innerWidth = Math.round(WIDTH * (1 - 2 * MARGIN));
  const innerHeight = Math.round(HEIGHT * (1 - 2 * MARGIN));

  const shoe = await sharp(trimmed)
    .resize({ width: innerWidth, height: innerHeight, fit: "inside" })
    .toBuffer();

  let picture = sharp({
    create: {
      width: WIDTH,
      height: HEIGHT,
      channels: 3,
      background: "#ffffff",
    },
  }).composite([{ input: shoe, gravity: "centre" }]);

  if (extension === ".png") picture = picture.png({ compressionLevel: 9 });
  else if (extension === ".webp") picture = picture.webp({ quality: QUALITY });
  else
    picture = picture.jpeg({
      quality: QUALITY,
      progressive: true,
      mozjpeg: true,
    });

  const target = path.join(outputDir, file);
  await picture.toFile(target);

  return {
    before: (await fs.stat(source)).size,
    after: (await fs.stat(target)).size,
    note,
  };
}

let names;
try {
  names = (await fs.readdir(inputDir)).filter((name) =>
    /\.(jpe?g|png|webp)$/i.test(name),
  );
} catch {
  console.error(`Could not open the folder: ${inputDir}`);
  process.exit(1);
}

if (names.length === 0) {
  console.error(`No .jpg, .png or .webp photos found in: ${inputDir}`);
  process.exit(1);
}

await fs.mkdir(outputDir, { recursive: true });
console.log(
  `Photos: ${names.length}\nFrom:   ${inputDir}\nTo:     ${outputDir}\n`,
);

let done = 0;
let failed = 0;
let totalBefore = 0;
let totalAfter = 0;

for (const name of names.sort()) {
  try {
    const { before, after, note } = await fitPhoto(name);
    totalBefore += before;
    totalAfter += after;
    done += 1;
    const heavier =
      after > before
        ? "   (heavier than the original: save this photo as .jpg instead)"
        : "";
    const detail =
      note && note !== "backdrop made white"
        ? `   (${note}, please check it)`
        : "";
    console.log(
      `  ok      ${name}   ${kb(before)} -> ${kb(after)}${heavier}${detail}`,
    );
  } catch (error) {
    failed += 1;
    console.log(
      `  FAILED  ${name}   ${error instanceof Error ? error.message : error}`,
    );
  }
}

console.log(
  `\nDone: ${done} fixed, ${failed} failed. Total ${kb(totalBefore)} -> ${kb(totalAfter)}.`,
);
if (done > 0) {
  console.log(
    "Upload the files from the output folder to Supabase Storage (bucket: sneakers) with the same names.",
  );
}
process.exit(failed > 0 && done === 0 ? 1 : 0);
