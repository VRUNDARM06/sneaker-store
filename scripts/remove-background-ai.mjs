// Cuts the shoe out of a photo with an AI model and puts it on pure white.
// For photos the plain method (whiten-backdrop.mjs) cannot handle: dark walls,
// coloured walls, floors, shadows, busy scenes.
//
// It needs one extra package, installed on your computer only (not added to your project):
//   npm install --no-save --onnxruntime-node-install-cuda=skip @imgly/background-removal-node
//
// LICENSE NOTE: that package is licensed under the GNU Affero General Public License (AGPL-3.0).
// Using it as a tool on your own computer to prepare photos is the simple case. If you ever put
// it inside your website or offer it as a service, read the license first, or ask IMG.LY for a
// commercial license.

import sharp from "sharp";

export const INSTALL_HELP =
  "The AI package is not installed. Run this once, then try again:\n" +
  "  npm install --no-save --onnxruntime-node-install-cuda=skip @imgly/background-removal-node";

const EDGE_LOW = 50; // alpha below this counts as empty (removes faint dark halos)
const EDGE_HIGH = 230; // alpha above this counts as solid
const MIN_SHOE = 0.03; // if less than this share of the photo is kept, the AI found no shoe

let removeFunction = null;

export async function loadAi() {
  if (removeFunction) return;
  try {
    ({ removeBackground: removeFunction } =
      await import("@imgly/background-removal-node"));
  } catch {
    throw new Error(INSTALL_HELP);
  }
}

/** A square window filter on a 0/1 mask: "dilate" grows it, "erode" shrinks it. Outside the picture counts as 0 for dilate and 1 for erode. */
function boxFilter(mask, width, height, radius, mode) {
  const outside = mode === "erode" ? 1 : 0;
  const full = 2 * radius + 1;
  const pass = (source, horizontal) => {
    const lines = horizontal ? height : width;
    const length = horizontal ? width : height;
    const out = new Uint8Array(width * height);
    const prefix = new Int32Array(length + 1);
    const index = (line, i) =>
      horizontal ? line * width + i : i * width + line;
    for (let line = 0; line < lines; line++) {
      for (let i = 0; i < length; i++)
        prefix[i + 1] = prefix[i] + source[index(line, i)];
      for (let i = 0; i < length; i++) {
        const from = Math.max(0, i - radius),
          to = Math.min(length - 1, i + radius);
        const inside = prefix[to + 1] - prefix[from];
        const total = inside + outside * (full - (to - from + 1));
        out[index(line, i)] =
          mode === "dilate" ? (total > 0 ? 1 : 0) : total === full ? 1 : 0;
      }
    }
    return out;
  };
  return pass(pass(mask, true), false);
}

/** Pixels (not solid) that are joined to the edge of the picture */
function reachFromEdge(solid, width, height) {
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0,
    tail = 0;
  const add = (p) => {
    if (!solid[p] && !seen[p]) {
      seen[p] = 1;
      queue[tail++] = p;
    }
  };
  for (let x = 0; x < width; x++) {
    add(x);
    add((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    add(y * width);
    add(y * width + width - 1);
  }
  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    if (x > 0) add(p - 1);
    if (x < width - 1) add(p + 1);
    if (p >= width) add(p - width);
    if (p < width * (height - 1)) add(p + width);
  }
  return seen;
}

/**
 * Puts a cut-out (RGBA pixels) on white. Exported so it can be tested without the AI.
 *
 * The AI is unsure about white shoes on a white backdrop and leaves parts of the shoe
 * half see-through. Turning those into white would wash the shoe out. So this step:
 *   1. decides what is "shoe" (clearly kept pixels),
 *   2. closes narrow bites in its edge and fills holes inside it (a see-through gap of
 *      a lace loop stays open because it is small),
 *   3. keeps the real pixels of everything inside, and only softens the outline.
 *
 * options: low and high set which transparency counts as empty or solid (0 to 255),
 *   closeRadius closes bites narrower than twice this many pixels,
 *   minHole is the smallest enclosed hole, as a share of the picture, that is filled,
 *   original is the photo itself as RGB pixels. Where the AI said "see-through" but this
 *   step decides it is shoe, the photo's own colours are used (the AI keeps junk colours there).
 */
export function placeOnWhite(rgba, width, height, options = {}) {
  const {
    low = 50,
    high = 230,
    closeRadius = 0,
    minHole = 0.003,
    original = null,
  } = options;
  const total = width * height;

  const alpha = new Float32Array(total);
  const solid = new Uint8Array(total);
  for (let p = 0; p < total; p++) {
    alpha[p] = Math.min(1, Math.max(0, (rgba[p * 4 + 3] - low) / (high - low)));
    solid[p] = alpha[p] >= 0.5 ? 1 : 0;
  }

  let shape = solid;
  if (closeRadius > 0)
    shape = boxFilter(
      boxFilter(shape, width, height, closeRadius, "dilate"),
      width,
      height,
      closeRadius,
      "erode",
    );

  // fill holes inside the shoe that are big enough to be shoe, not a gap
  if (minHole > 0) {
    const outer = reachFromEdge(shape, width, height);
    const seen = new Uint8Array(total);
    const queue = new Int32Array(total);
    shape = Uint8Array.from(shape);
    for (let start = 0; start < total; start++) {
      if (shape[start] || outer[start] || seen[start]) continue;
      let head = 0,
        tail = 0;
      queue[tail++] = start;
      seen[start] = 1;
      while (head < tail) {
        const p = queue[head++];
        const x = p % width;
        const neighbours = [
          x > 0 ? p - 1 : -1,
          x < width - 1 ? p + 1 : -1,
          p >= width ? p - width : -1,
          p < total - width ? p + width : -1,
        ];
        for (const n of neighbours)
          if (n >= 0 && !shape[n] && !outer[n] && !seen[n]) {
            seen[n] = 1;
            queue[tail++] = n;
          }
      }
      if (tail / total >= minHole)
        for (let i = 0; i < tail; i++) shape[queue[i]] = 1;
    }
  }

  // inside the shape the real pixels stay; at the outline the AI's own softness is kept
  const out = Buffer.alloc(total * 3);
  let kept = 0;
  for (let p = 0; p < total; p++) {
    const a = shape[p] ? (solid[p] ? Math.max(alpha[p], 1) : 1) : alpha[p];
    kept += a;
    const restored = original !== null && shape[p] && !solid[p]; // the shoe, as decided here, not as the AI saw it
    for (let c = 0; c < 3; c++) {
      const value = restored ? original[p * 3 + c] : rgba[p * 4 + c];
      out[p * 3 + c] = Math.round(value * a + 255 * (1 - a));
    }
  }
  return { rgb: out, share: kept / total };
}

/** How light the photo's backdrop is (0 to 255), from the median colour along its border */
async function backdropLightness(png) {
  const { data, info } = await sharp(png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const values = [];
  const take = (x, y) => {
    const i = (y * info.width + x) * 3;
    values.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  };
  for (let x = 0; x < info.width; x += 3) {
    take(x, 0);
    take(x, info.height - 1);
  }
  for (let y = 0; y < info.height; y += 3) {
    take(0, y);
    take(info.width - 1, y);
  }
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

/**
 * @param {Buffer} input  the photo
 * @param {{ model?: "small" | "medium" }} options  "medium" is slower and cleaner
 */
export async function removeBackgroundWithAi(input, { model = "medium" } = {}) {
  await loadAi();

  const png = await sharp(input)
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
  const blob = await removeFunction(new Blob([png], { type: "image/png" }), {
    model,
    output: { format: "image/png" },
  });
  const cut = Buffer.from(await blob.arrayBuffer());

  const { data, info } = await sharp(cut)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // On a light backdrop a generous cut is safe (a faint edge is almost invisible on white).
  // On a dark or coloured backdrop the edge must be tight, or a dark halo is left around the shoe.
  const light = await backdropLightness(png);
  const options =
    light >= 200
      ? {
          low: 10,
          high: 150,
          closeRadius: Math.round(0.012 * Math.min(info.width, info.height)),
        }
      : { low: 50, high: 230, closeRadius: 0 };
  const { data: photo, info: photoInfo } = await sharp(png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sameSize =
    photoInfo.width === info.width && photoInfo.height === info.height;
  const { rgb, share } = placeOnWhite(data, info.width, info.height, {
    ...options,
    original: sameSize ? photo : null,
  });

  if (share < MIN_SHOE) {
    return {
      buffer: input,
      whitened: false,
      note: "the AI could not find the shoe, the photo was kept as it is",
      share,
    };
  }

  const buffer = await sharp(rgb, {
    raw: { width: info.width, height: info.height, channels: 3 },
  })
    .png()
    .toBuffer();
  return { buffer, whitened: true, note: "backdrop removed with AI", share };
}
