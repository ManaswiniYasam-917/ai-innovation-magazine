import QRCode from 'qrcode';

const qrCache = new Map();
const qrSvgCache = new Map();

export async function generateQrDataUrl(url, options = {}) {
  if (!url) return '';
  const target = String(url);
  const dark = options.dark || '#111827';
  const light = options.light || '#ffffff';
  const key = `${target}|${dark}|${light}`;
  if (qrCache.has(key)) return qrCache.get(key);
  try {
    const dataUrl = await QRCode.toDataURL(target, {
      width: options.width || 240,
      margin: 2,
      errorCorrectionLevel: 'Q',
      color: {
        dark,
        light,
      },
    });
    qrCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    return '';
  }
}

export async function generateQrSvg(url, options = {}) {
  if (!url) return '';
  const target = String(url);
  const dark = options.dark || '#111827';
  const light = options.light || '#ffffff';
  const key = `svg|${target}|${dark}|${light}`;
  if (qrSvgCache.has(key)) return qrSvgCache.get(key);
  try {
    const svg = await QRCode.toString(target, {
      type: 'svg',
      width: options.width || 240,
      margin: 2,
      errorCorrectionLevel: 'Q',
      color: {
        dark,
        light,
      },
    });
    qrSvgCache.set(key, svg);
    return svg;
  } catch {
    return '';
  }
}
