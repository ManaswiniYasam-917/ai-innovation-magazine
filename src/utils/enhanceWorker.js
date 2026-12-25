// Pure JS image enhancement kernels executed inside a background Web Worker.
// Implements:
//  1) Diagram/Chart vs Photo/Screenshot detection
//  2) White-margin auto-crop with 2% padding (for diagrams/charts)
//  3) Two-pass separable Lanczos-3 high-quality upscaling (never plain bilinear)
//  4) Light denoise (for photos) & Unsharp Mask sharpening (radius 1px, ~80% normal)
//  5) Gentle contrast lift for thin lines, arrows, and diagram text
//  6) Lossless PNG export for diagrams, >=92% JPEG for photos/screenshots

function sinc(x) {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function lanczosKernel(x, a = 3) {
  if (x <= -a || x >= a) return 0;
  return sinc(x) * sinc(x / a);
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * Classifies an image as 'diagram' or 'photo' by sampling white/near-white background,
 * low-saturation flat tones, and sharp edge ratio.
 */
function detectImageType(data, width, height) {
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 14000)));
  let total = 0;
  let nearWhite = 0;
  let lowSat = 0;
  let flatNeighbors = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      total++;

      if (a < 200 || (r >= 238 && g >= 238 && b >= 238)) {
        nearWhite++;
      }
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC - minC <= 26) lowSat++;

      if (x + step < width) {
        const j = (y * width + (x + step)) * 4;
        const diff =
          Math.abs(r - data[j]) + Math.abs(g - data[j + 1]) + Math.abs(b - data[j + 2]);
        if (diff <= 14) flatNeighbors++;
      }
    }
  }

  const whiteRatio = nearWhite / (total || 1);
  const lowSatRatio = lowSat / (total || 1);
  const flatRatio = flatNeighbors / (total || 1);

  if (whiteRatio >= 0.34 && flatRatio >= 0.58) return 'diagram';
  if (whiteRatio >= 0.52) return 'diagram';
  if (lowSatRatio >= 0.85 && flatRatio >= 0.72) return 'diagram';
  return 'photo';
}

/**
 * Finds the tight bounding box of non-white content and expands it by 2% padding.
 * Returns null if the image is completely blank or almost already full-bleed.
 */
function findAutoCropBox(data, width, height) {
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  const isBg = (r, g, b, a) => a < 40 || (r >= 246 && g >= 246 && b >= 246);

  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = row + x * 4;
      if (!isBg(data[i], data[i + 1], data[i + 2], data[i + 3])) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const padX = Math.round(contentW * 0.02);
  const padY = Math.round(contentH * 0.02);

  const cx = Math.max(0, minX - padX);
  const cy = Math.max(0, minY - padY);
  const cw = Math.min(width - cx, contentW + padX * 2);
  const ch = Math.min(height - cy, contentH + padY * 2);

  // Skip cropping if less than 4% total margin removed
  if (cw >= width * 0.96 && ch >= height * 0.96) return null;
  if (cw < 40 || ch < 40) return null;

  return { x: cx, y: cy, w: cw, h: ch };
}

/**
 * Separable two-pass Lanczos-3 resampling for crisp edges and legible diagram text.
 */
function resampleLanczos3(srcData, srcW, srcH, dstW, dstH) {
  const a = 3;
  // Pass 1: horizontal resize into Float32 temp buffer
  const temp = new Float32Array(dstW * srcH * 4);
  const scaleX = srcW / dstW;
  const supportX = a * Math.max(1, scaleX);

  const xContrib = new Array(dstW);
  for (let dx = 0; dx < dstW; dx++) {
    const center = (dx + 0.5) * scaleX - 0.5;
    const left = Math.max(0, Math.floor(center - supportX));
    const right = Math.min(srcW - 1, Math.ceil(center + supportX));
    const weights = [];
    let sum = 0;
    for (let sx = left; sx <= right; sx++) {
      const w = lanczosKernel((sx - center) / Math.max(1, scaleX), a);
      weights.push(w);
      sum += w;
    }
    const inv = sum !== 0 ? 1 / sum : 1;
    for (let k = 0; k < weights.length; k++) weights[k] *= inv;
    xContrib[dx] = { left, weights };
  }

  for (let sy = 0; sy < srcH; sy++) {
    const srcRow = sy * srcW * 4;
    const tmpRow = sy * dstW * 4;
    for (let dx = 0; dx < dstW; dx++) {
      const { left, weights } = xContrib[dx];
      let r = 0, g = 0, b = 0, al = 0;
      for (let k = 0; k < weights.length; k++) {
        const idx = srcRow + (left + k) * 4;
        const w = weights[k];
        r += srcData[idx] * w;
        g += srcData[idx + 1] * w;
        b += srcData[idx + 2] * w;
        al += srcData[idx + 3] * w;
      }
      const o = tmpRow + dx * 4;
      temp[o] = r;
      temp[o + 1] = g;
      temp[o + 2] = b;
      temp[o + 3] = al;
    }
  }

  // Pass 2: vertical resize into Uint8ClampedArray
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const scaleY = srcH / dstH;
  const supportY = a * Math.max(1, scaleY);

  for (let dy = 0; dy < dstH; dy++) {
    const center = (dy + 0.5) * scaleY - 0.5;
    const top = Math.max(0, Math.floor(center - supportY));
    const bottom = Math.min(srcH - 1, Math.ceil(center + supportY));
    const weights = [];
    let sum = 0;
    for (let sy = top; sy <= bottom; sy++) {
      const w = lanczosKernel((sy - center) / Math.max(1, scaleY), a);
      weights.push(w);
      sum += w;
    }
    const inv = sum !== 0 ? 1 / sum : 1;
    for (let k = 0; k < weights.length; k++) weights[k] *= inv;

    const outRow = dy * dstW * 4;
    for (let dx = 0; dx < dstW; dx++) {
      let r = 0, g = 0, b = 0, al = 0;
      for (let k = 0; k < weights.length; k++) {
        const idx = ((top + k) * dstW + dx) * 4;
        const w = weights[k];
        r += temp[idx] * w;
        g += temp[idx + 1] * w;
        b += temp[idx + 2] * w;
        al += temp[idx + 3] * w;
      }
      const o = outRow + dx * 4;
      out[o] = clampByte(Math.round(r));
      out[o + 1] = clampByte(Math.round(g));
      out[o + 2] = clampByte(Math.round(b));
      out[o + 3] = clampByte(Math.round(al));
    }
  }

  return out;
}

/**
 * Light 3x3 Gaussian blur helper for unsharp mask & photo denoise.
 */
function boxBlur3x3(data, width, height) {
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y2 = y < height - 1 ? y + 1 : y;
    for (let x = 0; x < width; x++) {
      const x0 = x > 0 ? x - 1 : x;
      const x2 = x < width - 1 ? x + 1 : x;
      const i00 = (y0 * width + x0) * 4;
      const i01 = (y0 * width + x) * 4;
      const i02 = (y0 * width + x2) * 4;
      const i10 = (y * width + x0) * 4;
      const i11 = (y * width + x) * 4;
      const i12 = (y * width + x2) * 4;
      const i20 = (y2 * width + x0) * 4;
      const i21 = (y2 * width + x) * 4;
      const i22 = (y2 * width + x2) * 4;

      for (let c = 0; c < 3; c++) {
        out[i11 + c] =
          (data[i00 + c] + data[i01 + c] * 2 + data[i02 + c] +
            data[i10 + c] * 2 + data[i11 + c] * 4 + data[i12 + c] * 2 +
            data[i20 + c] + data[i21 + c] * 2 + data[i22 + c]) >> 4;
      }
      out[i11 + 3] = data[i11 + 3];
    }
  }
  return out;
}

/**
 * Applies Unsharp Mask (radius ~1px) + subtle contrast boost so thin lines and text pop crisply.
 */
function applyUnsharpAndContrast(data, width, height, { amount = 0.8, contrast = 1.12, denoise = false }) {
  const src = denoise ? boxBlur3x3(data, width, height) : data;
  const blur = boxBlur3x3(src, width, height);
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const orig = src[i + c];
      const sharpened = orig + amount * (orig - blur[i + c]);
      const contrasted = (sharpened - 128) * contrast + 128;
      out[i + c] = clampByte(Math.round(contrasted));
    }
    out[i + 3] = data[i + 3];
  }
  return out;
}

/**
 * Estimates minimum readable text height (in CSS px when rendered full-width on 1920x1080)
 * by measuring the height of compact horizontal ink-run bands inside diagrams.
 */
function estimateMinTextPx(data, width, height, isDiagram) {
  if (!isDiagram) return 16; // photos/screenshots aren't text-bound line diagrams
  // Target display width of a full-column figure on 1920x1080 is ~870px CSS
  const displayScale = 870 / Math.max(1, width);
  const rowHasInk = new Uint8Array(height);
  let darkRows = 0;
  for (let y = 0; y < height; y++) {
    let transitions = 0;
    let prevDark = false;
    const row = y * width * 4;
    const xStep = Math.max(1, Math.floor(width / 320));
    for (let x = 0; x < width; x += xStep) {
      const i = row + x * 4;
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      const isDark = data[i + 3] > 120 && lum < 165;
      if (isDark !== prevDark) {
        transitions++;
        prevDark = isDark;
      }
    }
    // Text lines have multiple horizontal light/dark transitions
    if (transitions >= 8) {
      rowHasInk[y] = 1;
      darkRows++;
    }
  }
  if (darkRows < 5) return 16;

  // Measure median band height of compact text-like rows
  const bands = [];
  let run = 0;
  for (let y = 0; y < height; y++) {
    if (rowHasInk[y]) {
      run++;
    } else if (run > 0) {
      if (run >= 4 && run <= Math.max(36, Math.round(height * 0.08))) {
        bands.push(run);
      }
      run = 0;
    }
  }
  if (!bands.length) return 15;
  bands.sort((a, b) => a - b);
  const p25 = bands[Math.floor(bands.length * 0.25)];
  const est = Math.round(p25 * displayScale);
  return Math.max(9, Math.min(28, est));
}

async function blobToDataUrl(blob) {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

self.onmessage = async (event) => {
  const { id, blob, sharpness = 'normal', stronger = false } = event.data;
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      throw new Error('OffscreenCanvas unavailable in worker');
    }

    const bitmap = await createImageBitmap(blob);
    const origW = bitmap.width;
    const origH = bitmap.height;

    // Draw original image onto OffscreenCanvas to read pixels
    const readCanvas = new OffscreenCanvas(origW, origH);
    const readCtx = readCanvas.getContext('2d');
    readCtx.fillStyle = '#FFFFFF';
    readCtx.fillRect(0, 0, origW, origH);
    readCtx.drawImage(bitmap, 0, 0);
    const origImgData = readCtx.getImageData(0, 0, origW, origH);
    bitmap.close();

    const kind = detectImageType(origImgData.data, origW, origH);
    const isDiagram = kind === 'diagram';

    // Step 1: Auto-crop empty white margins on diagrams (with 2% padding)
    let workData = origImgData.data;
    let workW = origW;
    let workH = origH;
    let cropped = false;

    if (isDiagram) {
      const box = findAutoCropBox(workData, workW, workH);
      if (box) {
        const cropCanvas = new OffscreenCanvas(box.w, box.h);
        const cropCtx = cropCanvas.getContext('2d');
        cropCtx.putImageData(origImgData, -box.x, -box.y);
        const croppedImg = cropCtx.getImageData(0, 0, box.w, box.h);
        workData = croppedImg.data;
        workW = box.w;
        workH = box.h;
        cropped = true;
      }
    }

    // Step 2: Determine target resolution (Diagrams -> min 3000px long side; Photos -> min 2000px wide)
    const maxCap = 3200; // keep browser memory safe while staying ultra-sharp
    let dstW = workW;
    let dstH = workH;
    const longSide = Math.max(workW, workH);

    if (isDiagram) {
      const targetLong = stronger ? 3200 : 3000;
      if (longSide < targetLong) {
        const scale = targetLong / longSide;
        dstW = Math.min(maxCap, Math.round(workW * scale));
        dstH = Math.min(maxCap, Math.round(workH * scale));
      }
    } else if (workW < 2000) {
      const scale = Math.min(2.2, 2000 / workW);
      dstW = Math.min(maxCap, Math.round(workW * scale));
      dstH = Math.min(maxCap, Math.round(workH * scale));
    }

    // Step 3: High-quality Lanczos-3 upscaling (skip if size unchanged)
    let finalData = workData;
    if (dstW !== workW || dstH !== workH) {
      // If source is huge or ratio is tiny, Lanczos3 handles cleanly in chunks
      finalData = resampleLanczos3(workData, workW, workH, dstW, dstH);
    }

    // Step 4: Sharpening & gentle contrast lift
    const sharpAmount =
      sharpness === 'low' ? 0.35 : sharpness === 'high' || stronger ? 1.35 : isDiagram ? 0.8 : 0.45;
    const contrastBoost = isDiagram ? (stronger ? 1.24 : 1.14) : 1.04;

    finalData = applyUnsharpAndContrast(finalData, dstW, dstH, {
      amount: sharpAmount,
      contrast: contrastBoost,
      denoise: !isDiagram,
    });

    const outCanvas = new OffscreenCanvas(dstW, dstH);
    const outCtx = outCanvas.getContext('2d');
    outCtx.putImageData(new ImageData(finalData, dstW, dstH), 0, 0);

    // Save lossless PNG for diagrams, high-quality >=92% JPEG for photos/screenshots
    const outBlob = isDiagram
      ? await outCanvas.convertToBlob({ type: 'image/png' })
      : await outCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.93 });

    const dataUrl = await blobToDataUrl(outBlob);
    const estMinTextPx = estimateMinTextPx(finalData, dstW, dstH, isDiagram);

    self.postMessage({
      id,
      ok: true,
      result: {
        dataUrl,
        kind,
        origWidth: origW,
        origHeight: origH,
        enhancedWidth: dstW,
        enhancedHeight: dstH,
        cropped,
        sharpness: stronger ? 'high' : sharpness,
        estMinTextPx,
        readable: estMinTextPx >= 14,
      },
    });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err?.message || 'Enhancement worker error',
    });
  }
};
