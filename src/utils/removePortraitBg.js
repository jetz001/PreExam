/**
 * Edge-seeded flood-fill background removal for studio portraits.
 * Starts from image borders so white clothing inside the subject is preserved.
 */
export async function removeStudioBackgroundToBlob(imageSrc) {
  const img = await loadImage(imageSrc);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('Invalid image dimensions');

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Check if image already has significant transparency
  let transparentBorderCount = 0;
  for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 20))) {
    if (data[x * 4 + 3] < 20) transparentBorderCount++;
  }
  if (transparentBorderCount > 15) {
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  // Sample border points (corners + top/left/right midpoints) and ignore dark subject pixels
  // (e.g. a black skirt touching the bottom-right corner would skew a naive 4-corner average).
  const sampleCoords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w * 0.25), 0],
    [Math.floor(w * 0.5), 0],
    [Math.floor(w * 0.75), 0],
    [0, Math.floor(h * 0.5)],
    [w - 1, Math.floor(h * 0.5)],
  ];
  const samples = sampleCoords.map(([x, y]) => {
    const idx = (y * w + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return { r, g, b, maxC, sat: maxC - minC };
  });
  const brightNeutral = samples.filter((s) => s.maxC >= 200 && s.sat <= 35);
  const chosen = brightNeutral.length > 0
    ? brightNeutral
    : [samples.reduce((best, s) => (s.maxC > best.maxC ? s : best), samples[0])];

  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const s of chosen) {
    bgR += s.r;
    bgG += s.g;
    bgB += s.b;
  }
  bgR /= chosen.length;
  bgG /= chosen.length;
  bgB /= chosen.length;

  const isBgPixel = (idx) => {
    const a = data[idx + 3];
    if (a < 20) return true;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    // Studio light-gray / off-white background
    return maxC >= 205 && sat <= 32 && dist <= 95;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x, y) => {
    const p = y * w + x;
    if (visited[p]) return;
    if (isBgPixel(p * 4)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  // Clear background & feather 1px edge
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const idx = p * 4;
      if (visited[p]) {
        data[idx + 3] = 0;
      } else {
        // Soften boundary pixels adjacent to removed background
        let bgNeighbors = 0;
        if (x > 0 && visited[p - 1]) bgNeighbors++;
        if (x < w - 1 && visited[p + 1]) bgNeighbors++;
        if (y > 0 && visited[p - w]) bgNeighbors++;
        if (y < h - 1 && visited[p + w]) bgNeighbors++;
        if (bgNeighbors > 0) {
          const maxC = Math.max(data[idx], data[idx + 1], data[idx + 2]);
          if (maxC > 190) {
            data[idx + 3] = Math.round(data[idx + 3] * (bgNeighbors >= 2 ? 0.35 : 0.65));
          }
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function removeStudioBackgroundToDataUrl(imageSrc) {
  const blob = await removeStudioBackgroundToBlob(imageSrc);
  if (!blob) return imageSrc;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || imageSrc));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
