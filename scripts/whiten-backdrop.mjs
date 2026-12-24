// Turns the plain, light backdrop of a product photo into pure white.
//
// How it works:
//   1. It looks at the border of the picture to find the backdrop colour.
//   2. Starting from the border, it spreads inwards over pixels that are close to that
//      colour AND change only gently from one pixel to the next. It stops at the edge
//      of the shoe, so a white or light shoe keeps its shape and details.
//   3. Everything it reached becomes white, with a soft edge. Shadows that are darker
//      than the backdrop stay.
//
// It is careful: if the backdrop is not a plain light colour, the photo is left as it is.

import sharp from "sharp";

const BORDER = 3; // pixels at the edge used to read the backdrop colour
const MAX_DISTANCE = 26; // how far from the backdrop colour a pixel may be (0 to 255)
const MAX_STEP = 6; // how much the colour may change from one pixel to the next
const MIN_LIGHTNESS = 185; // a backdrop darker than this is not whitened
const MIN_PLAIN_BORDER = 0.85; // share of the border that must match the backdrop colour
const MAX_CORE_FILL = 0.02; // if more than this share of the shoe's middle was turned white, it leaked into the shoe
const MIN_SHOE_SHARE = 0.04; // what is left over (the shoe) must cover at least this share of the picture
const MAX_ROUGHNESS = 5; // how much neighbouring backdrop pixels may differ on average (noise, texture)

const median = (values) => {
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.floor(sorted.length / 2)];
};

/**
 * @param {Buffer} input  an image (any format sharp reads)
 * @returns {Promise<{ buffer: Buffer, whitened: boolean, note: string, share: number }>}
 */
export async function whitenBackdrop(input) {
  const { data, info } = await sharp(input)
    .flatten({ background: "#ffffff" })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const keep = (note) => ({ buffer: input, whitened: false, note, share: 0 });
  if (w < 40 || h < 40) return keep("photo too small");

  // 1. the backdrop colour: the median colour along the border
  const reds = [],
    greens = [],
    blues = [];
  const border = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < BORDER || y < BORDER || x >= w - BORDER || y >= h - BORDER)
        border.push(y * w + x);
    }
  }
  for (const p of border) {
    reds.push(data[p * 3]);
    greens.push(data[p * 3 + 1]);
    blues.push(data[p * 3 + 2]);
  }
  const br = median(reds),
    bg = median(greens),
    bb = median(blues);
  const lightness = 0.299 * br + 0.587 * bg + 0.114 * bb;
  if (lightness < MIN_LIGHTNESS) return keep("backdrop is not light");

  const distance = (p) =>
    Math.max(
      Math.abs(data[p * 3] - br),
      Math.abs(data[p * 3 + 1] - bg),
      Math.abs(data[p * 3 + 2] - bb),
    );
  const plain =
    border.filter((p) => distance(p) <= MAX_DISTANCE).length / border.length;
  if (plain < MIN_PLAIN_BORDER) return keep("backdrop is not a plain colour");

  // A backdrop with a lot of noise or texture would be whitened in patches. Leave it alone.
  let roughSum = 0,
    roughCount = 0;
  const jump = (a, b) =>
    Math.max(
      Math.abs(data[a * 3] - data[b * 3]),
      Math.abs(data[a * 3 + 1] - data[b * 3 + 1]),
      Math.abs(data[a * 3 + 2] - data[b * 3 + 2]),
    );
  for (const y of [1, h - 2]) {
    for (let x = 1; x < w; x++) {
      const a = y * w + x,
        b = a - 1;
      if (distance(a) <= MAX_DISTANCE && distance(b) <= MAX_DISTANCE) {
        roughSum += jump(a, b);
        roughCount++;
      }
    }
  }
  for (const x of [1, w - 2]) {
    for (let y = 1; y < h; y++) {
      const a = y * w + x,
        b = a - w;
      if (distance(a) <= MAX_DISTANCE && distance(b) <= MAX_DISTANCE) {
        roughSum += jump(a, b);
        roughCount++;
      }
    }
  }
  if (roughCount > 0 && roughSum / roughCount > MAX_ROUGHNESS) {
    return keep("backdrop is not smooth (it has noise or texture)");
  }

  // 2. spread inwards from the border, never across a sharp edge
  const inside = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0,
    tail = 0;
  for (const p of border) {
    if (distance(p) <= MAX_DISTANCE && !inside[p]) {
      inside[p] = 1;
      queue[tail++] = p;
    }
  }
  const step = (a, b) =>
    Math.max(
      Math.abs(data[a * 3] - data[b * 3]),
      Math.abs(data[a * 3 + 1] - data[b * 3 + 1]),
      Math.abs(data[a * 3 + 2] - data[b * 3 + 2]),
    );
  while (head < tail) {
    const p = queue[head++];
    const x = p % w,
      y = (p - x) / w;
    const neighbours = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const n of neighbours) {
      if (n < 0 || inside[n]) continue;
      if (distance(n) <= MAX_DISTANCE && step(p, n) <= MAX_STEP) {
        inside[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // 2b. Did it leak into the shoe? A white shoe on a near-white backdrop has no hard edge to stop the
  // spreading, and it can wash patches of the shoe out. Look at the middle of the biggest thing that
  // was NOT reached (the shoe): that middle should not have been touched.
  const leftover = new Uint8Array(w * h);
  let bestCount = 0,
    bx0 = 0,
    bx1 = 0,
    by0 = 0,
    by1 = 0;
  const labelQueue = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (inside[start] || leftover[start]) continue;
    let head2 = 0,
      tail2 = 0,
      x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    labelQueue[tail2++] = start;
    leftover[start] = 1;
    while (head2 < tail2) {
      const p = labelQueue[head2++];
      const x = p % w,
        y = (p - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const near = [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ];
      for (const n of near)
        if (n >= 0 && !inside[n] && !leftover[n]) {
          leftover[n] = 1;
          labelQueue[tail2++] = n;
        }
    }
    if (tail2 > bestCount) {
      bestCount = tail2;
      bx0 = x0;
      bx1 = x1;
      by0 = y0;
      by1 = y1;
    }
  }
  let coreFill = 0;
  if (bestCount > 0) {
    const cx0 = Math.round(bx0 + (bx1 - bx0) * 0.25),
      cx1 = Math.round(bx1 - (bx1 - bx0) * 0.25);
    const cy0 = Math.round(by0 + (by1 - by0) * 0.25),
      cy1 = Math.round(by1 - (by1 - by0) * 0.25);
    let filled = 0,
      area = 0;
    for (let y = cy0; y <= cy1; y++)
      for (let x = cx0; x <= cx1; x++) {
        area++;
        if (inside[y * w + x]) filled++;
      }
    coreFill = area > 0 ? filled / area : 0;
  }
  const shoeShare = bestCount / (w * h);
  if (coreFill > MAX_CORE_FILL || shoeShare < MIN_SHOE_SHARE) {
    return {
      buffer: input,
      whitened: false,
      note: "the plain method would wash out parts of the shoe, use --ai",
      share: 0,
      coreFill,
      shoeShare,
    };
  }

  // 3. paint it white, with a soft edge
  const mask = Buffer.alloc(w * h);
  for (let p = 0; p < w * h; p++) mask[p] = inside[p] ? 255 : 0;
  const { data: soft, info: softInfo } = await sharp(mask, {
    raw: { width: w, height: h, channels: 1 },
  })
    .blur(0.8)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const softChannels = softInfo.channels; // the blurred mask may come back with more than one channel
  const out = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) {
    const a = soft[p * softChannels] / 255;
    for (let c = 0; c < 3; c++)
      out[p * 3 + c] = Math.round(data[p * 3 + c] * (1 - a) + 255 * a);
  }

  const share = tail / (w * h);
  const buffer = await sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toBuffer();
  return {
    buffer,
    whitened: true,
    note: "backdrop made white",
    share,
    coreFill,
    shoeShare,
  };
}
