// Validates and prepares user-uploaded background images (JPG, PNG, WebP up to 15 MB).
// Compresses very large images (>3000px long edge) at 90% quality on the client.

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_DIMENSION = 3000;

export function validateBackgroundImage(file) {
  if (!file) return 'No file selected.';
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Please choose a JPG, PNG, or WebP image file.';
  }
  if (file.size > MAX_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return `Image is too large (${mb} MB). Maximum allowed size is 15 MB.`;
  }
  return null;
}

export function readAndOptimizeBackgroundImage(file) {
  const err = validateBackgroundImage(file);
  if (err) return Promise.reject(new Error(err));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const originalDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(originalDataUrl);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const longSide = Math.max(w, h);

        // Keep exact original if already <= 3000px
        if (longSide <= MAX_DIMENSION) {
          resolve(originalDataUrl);
          return;
        }

        const scale = MAX_DIMENSION / longSide;
        const tw = Math.round(w * scale);
        const th = Math.round(h * scale);

        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, tw, th);

        const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const optimized =
          outType === 'image/png'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.9);
        resolve(optimized);
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Estimates whether the target region of an image is light or dark
 * so Thank-You text automatically selects high-contrast ink.
 */
export function detectImageTone(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve('dark');
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 6, 24, 14);
        let sum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          // Relative perceived luminance
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          count++;
        }
        const avg = count ? sum / count : 120;
        resolve(avg >= 145 ? 'light' : 'dark');
      } catch {
        resolve('dark');
      }
    };
    img.onerror = () => resolve('dark');
    img.src = src;
  });
}
