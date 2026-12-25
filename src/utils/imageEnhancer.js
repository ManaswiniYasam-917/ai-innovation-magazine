// Main-thread coordinator for the Auto-Enhance background Web Worker.
// Includes SHA-256 IndexedDB caching so re-uploading the same document opens near-instantly.
import { getCachedEnhancement, putCachedEnhancement } from './storage';

let workerInstance = null;
let jobCounter = 0;
const pendingJobs = new Map();

function getWorker() {
  if (workerInstance) return workerInstance;
  try {
    workerInstance = new Worker(new URL('./enhanceWorker.js', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (event) => {
      const { id, ok, result, error } = event.data || {};
      const entry = pendingJobs.get(id);
      if (!entry) return;
      pendingJobs.delete(id);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error || 'Enhancement failed'));
    };
    workerInstance.onerror = (err) => {
      for (const [, entry] of pendingJobs) {
        entry.reject(err instanceof Error ? err : new Error('Worker crashed'));
      }
      pendingJobs.clear();
    };
    return workerInstance;
  } catch {
    return null;
  }
}

async function computeHash(blob, suffix) {
  try {
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const hex = Array.from(new Uint8Array(digest))
      .slice(0, 12)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `enh_v1_${hex}_${suffix}`;
  } catch {
    return null;
  }
}

export async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

function getNaturalSize(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 500 });
    img.onerror = () => resolve({ w: 800, h: 500 });
    img.src = dataUrl;
  });
}

/**
 * Enhances a single image (dataUrl or Blob) in the background worker with persistent caching.
 * Never throws destructively on failure — falls back cleanly to the original image at 100% width.
 */
export async function enhanceImageAsset(srcDataUrl, { sharpness = 'normal', stronger = false } = {}) {
  try {
    const blob = await dataUrlToBlob(srcDataUrl);
    const suffix = `${sharpness}_${stronger ? 'strong' : 'std'}`;
    const cacheKey = await computeHash(blob, suffix);

    if (cacheKey) {
      const cached = await getCachedEnhancement(cacheKey);
      if (cached?.dataUrl) {
        return { ...cached, originalUrl: srcDataUrl, fromCache: true };
      }
    }

    const worker = getWorker();
    if (!worker) {
      throw new Error('Background image worker unavailable');
    }

    const result = await new Promise((resolve, reject) => {
      const id = ++jobCounter;
      pendingJobs.set(id, { resolve, reject });
      worker.postMessage({ id, blob, sharpness, stronger });
    });

    if (cacheKey) {
      await putCachedEnhancement(cacheKey, result);
    }

    return { ...result, originalUrl: srcDataUrl, fromCache: false };
  } catch (err) {
    const size = await getNaturalSize(srcDataUrl);
    return {
      dataUrl: srcDataUrl,
      originalUrl: srcDataUrl,
      kind: 'photo',
      origWidth: size.w,
      origHeight: size.h,
      enhancedWidth: size.w,
      enhancedHeight: size.h,
      cropped: false,
      sharpness,
      estMinTextPx: 14,
      readable: true,
      fallback: true,
      warning: err?.message || 'Enhanced fallback to original image.',
    };
  }
}

/**
 * Processes an array of extracted image data URLs sequentially in the background,
 * reporting progress ("Enhancing figure 1 of 3") after each figure.
 */
export async function enhanceBatch(dataUrls, { onProgress, sharpness = 'normal' } = {}) {
  const results = [];
  const total = dataUrls.length;
  for (let i = 0; i < total; i++) {
    onProgress?.({ index: i + 1, total, label: `Enhancing figure ${i + 1} of ${total}…` });
    const res = await enhanceImageAsset(dataUrls[i], { sharpness });
    results.push(res);
  }
  return results;
}
