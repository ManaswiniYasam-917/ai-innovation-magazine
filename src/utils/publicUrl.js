export function isLocalOrPrivateHost(urlStr) {
  if (!urlStr) return true;
  try {
    const u = new URL(urlStr);
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0') return true;
    if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
    return false;
  } catch {
    return true;
  }
}

export function slugifyMagazine(mag) {
  if (mag?.slug) return mag.slug;
  const raw = `${mag?.name || 'issue'}-${mag?.month || ''}-${mag?.year || ''}`;
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || mag?.id || 'issue';
}

export function resolveBaseUrlForQr(settings = {}) {
  const fromSettings = String(settings.resolvedPublicBaseUrl || settings.publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (fromSettings) return fromSettings;

  if (typeof window !== 'undefined' && window.location?.origin) {
    if (!isLocalOrPrivateHost(window.location.origin)) {
      return window.location.origin.replace(/\/+$/, '');
    }
  }
  return '';
}

/**
 * Builds short, stable public URLs:
 *  - Issue page: /m/:slug
 *  - Direct book: /m/:slug/read
 *  - Chapter deep link: /m/:slug/c/:chapterId
 */
export function buildMagazinePublicUrl(baseUrl, magazine, { mode = 'issue', chapterId = '' } = {}) {
  const slug = slugifyMagazine(magazine);
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  const subPath = chapterId
    ? `/m/${encodeURIComponent(slug)}/c/${encodeURIComponent(chapterId)}`
    : mode === 'read'
    ? `/m/${encodeURIComponent(slug)}/read`
    : `/m/${encodeURIComponent(slug)}`;
  // Use hash-based route when hosted on GitHub Pages so static hosting resolves without 404
  const isGhPages = /github\.io/i.test(cleanBase);
  const route = isGhPages ? `/#${subPath}` : subPath;
  return cleanBase ? `${cleanBase}${route}` : subPath;
}
