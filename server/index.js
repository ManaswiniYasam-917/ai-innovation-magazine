import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import sanitizeHtml from 'sanitize-html';

import { db, initDatabase, computeHash, logActivity } from './db.js';
import {
  authenticateCredentials,
  clearSessionCookies,
  requireAuth,
  requireRole,
  setSessionCookies,
  signPreviewToken,
  signSessionToken,
  verifyPreviewToken,
} from './auth.js';
import { broadcastMagazineUpdate, subscribeSse } from './sse.js';
import { parseDocxInDocumentOrder } from './docxParser.js';
import { parsePdfInReadingOrder } from './pdfParser.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3001);
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './server/uploads');
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || 'http://localhost:5173';
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN || 'http://localhost:5174';
const ENV_PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');

function getLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        const isVirtual =
          net.address.startsWith('192.168.56.') ||
          (net.mac && (net.mac.startsWith('0a:00:27') || net.mac.startsWith('00:50:56') || net.mac.startsWith('00:15:5d'))) ||
          /virtual|vmware|vbox|vethernet|wsl|docker|hyper-v/i.test(name);
        const isWifi = /wi-fi|wifi|wlan|wireless/i.test(name);
        const score = (isVirtual ? -100 : 0) + (isWifi ? 20 : 10);
        candidates.push({ address: net.address, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || '';
}

function isLocalOrPrivateUrl(urlStr) {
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

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function getMagazineSlug(mag, id) {
  if (mag?.slug) return slugify(mag.slug);
  const base = slugify(`${mag?.name || 'issue'}-${mag?.month || ''}-${mag?.year || ''}`);
  return base || id;
}

function resolvePublicBaseUrl(settingsObj = {}) {
  const configured = String(settingsObj.publicBaseUrl || ENV_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return {
      publicBaseUrl: configured,
      isConfigured: true,
      isLocalOrPrivate: isLocalOrPrivateUrl(configured),
      source: settingsObj.publicBaseUrl ? 'admin_settings' : 'env',
    };
  }
  const lanIp = process.env.NODE_ENV !== 'production' ? getLanIp() : '';
  const devUrl = lanIp ? `http://${lanIp}:5173` : '';
  return {
    publicBaseUrl: devUrl,
    isConfigured: false,
    isLocalOrPrivate: true,
    lanIp,
    source: devUrl ? 'lan_autodetect' : 'unset',
  };
}

const allowedOrigins = new Set([
  PUBLIC_ORIGIN,
  ADMIN_ORIGIN,
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  `http://localhost:${PORT}`,
]);
const lanIpBoot = getLanIp();
if (lanIpBoot) {
  allowedOrigins.add(`http://${lanIpBoot}:5173`);
  allowedOrigins.add(`http://${lanIpBoot}:5174`);
  allowedOrigins.add(`http://${lanIpBoot}:${PORT}`);
}
if (ENV_PUBLIC_BASE_URL) {
  try {
    allowedOrigins.add(new URL(ENV_PUBLIC_BASE_URL).origin);
  } catch {
    // ignore malformed env URL
  }
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.has(origin)) return cb(null, true);
      if (process.env.NODE_ENV !== 'production' && isLocalOrPrivateUrl(origin)) return cb(null, true);
      return cb(new Error('CORS origin not allowed'));
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '50mb' }));

// Content-hashed uploads served with cross-origin headers
app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    maxAge: '30d',
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  })
);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login requests. Please wait 15 minutes.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function sanitizeRichText(html) {
  if (!html) return '';
  return sanitizeHtml(String(html), {
    allowedTags: ['b', 'strong', 'i', 'em', 'u', 's', 'sup', 'sub', 'br', 'a', 'span', 'ul', 'ol', 'li', 'p'],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      span: ['style'],
    },
  });
}

function sanitizeProjectBlocks(blocks = []) {
  return (Array.isArray(blocks) ? blocks : []).map((b) => {
    const clean = { ...b };
    if (clean.html) clean.html = sanitizeRichText(clean.html);
    if (clean.type === 'flowFigure' && Array.isArray(clean.steps)) {
      clean.steps = clean.steps.map((s) => (s.html ? { ...s, html: sanitizeRichText(s.html) } : s));
    }
    return clean;
  });
}

function flattenSectionsToBlocks(sections = []) {
  const out = [];
  for (const sec of sections) {
    if (sec.visible === false) continue;
    out.push({
      id: `hdr-${sec.id}`,
      type: 'heading',
      title: sec.title,
      subtitle: sec.subtitle || '',
      sectionKey: sec.sectionKey || 'custom',
    });
    for (const blk of sec.blocks || []) {
      out.push(blk);
    }
  }
  return out;
}

function hydrateProjectRow(row) {
  const sections = JSON.parse(row.sections_json || '[]');
  const blocks = JSON.parse(row.blocks_json || '[]');
  const rawGlance = JSON.parse(row.at_a_glance_json || 'null');
  const meta = rawGlance?.__meta || {};
  const cleanGlance = rawGlance ? { ...rawGlance } : null;
  if (cleanGlance && '__meta' in cleanGlance) delete cleanGlance.__meta;
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    rollNo: row.roll_no,
    department: row.department,
    tags: JSON.parse(row.tags_json || '[]'),
    status: row.status,
    coverLogo: row.cover_logo,
    thumbnail: row.thumbnail,
    atAGlance: cleanGlance,
    summary: meta.summary || '',
    kicker: meta.kicker || '',
    sidebarBox: meta.sidebarBox || null,
    pullQuote: row.pull_quote,
    sections,
    blocks: sections.length > 0 ? flattenSectionsToBlocks(sections) : blocks,
    sourceFileName: row.source_file_name,
    originalFilePath: row.original_file_path,
    deletedAt: row.deleted_at,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getMagazineChapters(magazineId, includeHidden = false) {
  const rows = db
    .prepare(
      `SELECT p.*, mc.sort_order, mc.hidden
       FROM magazine_chapters mc
       JOIN projects p ON p.id = mc.project_id
       WHERE mc.magazine_id = ? AND p.deleted_at IS NULL
       ORDER BY mc.sort_order ASC`
    )
    .all(magazineId);

  return rows
    .filter((r) => includeHidden || !r.hidden)
    .map((r, idx) => ({
      ...hydrateProjectRow(r),
      magazineId,
      order: r.sort_order ?? idx + 1,
      hidden: Boolean(r.hidden),
    }));
}

function recordPendingChange(magazineId, summary) {
  try {
    const m = db.prepare('SELECT pending_changes_json FROM magazines WHERE id = ?').get(magazineId);
    if (!m) return;
    const list = JSON.parse(m.pending_changes_json || '[]');
    list.push({ summary, ts: Date.now() });
    db.prepare('UPDATE magazines SET pending_changes_json = ? WHERE id = ?').run(
      JSON.stringify(list.slice(-50)),
      magazineId
    );
  } catch {
    // non-fatal
  }
}

function computeMagazineDiff(row) {
  const draft = JSON.parse(row.draft_json || '{}');
  const draftChapters = getMagazineChapters(row.id, false);
  const pendingChanges = JSON.parse(row.pending_changes_json || '[]');

  if (!row.published_json) {
    return {
      isFirstPublish: true,
      unpublishedCount: Math.max(1, draftChapters.length + pendingChanges.length),
      changes: [
        `New magazine "${draft.name || row.name}" (${draft.month || row.month} ${draft.year || row.year}) with ${draftChapters.length} chapter(s)`,
        ...pendingChanges.map((c) => c.summary),
      ],
    };
  }

  const pub = JSON.parse(row.published_json);
  const pubChapters = Array.isArray(pub.chapters) ? pub.chapters : [];
  const changes = [];

  if (pub.name !== draft.name) changes.push(`Renamed magazine: "${pub.name}" → "${draft.name}"`);
  if (pub.month !== draft.month || pub.year !== draft.year) {
    changes.push(`Updated issue date: ${pub.month} ${pub.year} → ${draft.month} ${draft.year}`);
  }
  if ((pub.editorNote || '') !== (draft.editorNote || '')) changes.push("Updated Editor's Note");
  if ((pub.frontCoverImage || '') !== (draft.frontCoverImage || '')) changes.push('Replaced Front Cover image');
  if ((pub.backCoverImage || '') !== (draft.backCoverImage || '')) changes.push('Replaced Back Cover image');
  if ((pub.accentColor || '') !== (draft.accentColor || '')) changes.push('Changed accent color');

  const pubIds = pubChapters.map((c) => c.id);
  const draftIds = draftChapters.map((c) => c.id);
  if (pubIds.join(',') !== draftIds.join(',')) {
    changes.push(`Chapter order changed (${draftChapters.map((c, i) => `${i + 1}. ${c.title}`).join(' | ')})`);
  }

  for (const dc of draftChapters) {
    const pc = pubChapters.find((x) => x.id === dc.id);
    if (!pc) {
      changes.push(`Added chapter: "${dc.title}"`);
    } else if (pc.version !== dc.version || pc.updatedAt !== dc.updatedAt) {
      changes.push(`Edited chapter content/sections: "${dc.title}" (v${pc.version || 1} → v${dc.version || 1})`);
    }
  }
  for (const pc of pubChapters) {
    if (!draftChapters.some((x) => x.id === pc.id)) {
      changes.push(`Removed chapter: "${pc.title}"`);
    }
  }

  const merged = Array.from(new Set([...changes, ...pendingChanges.map((c) => c.summary)]));
  return {
    isFirstPublish: false,
    unpublishedCount: merged.length,
    changes: merged,
  };
}

function touchPublishedMagazinesForProject(projectId, changeSummary = '') {
  const mags = db
    .prepare(
      `SELECT m.* FROM magazines m
       JOIN magazine_chapters mc ON mc.magazine_id = m.id
       WHERE mc.project_id = ? AND m.deleted_at IS NULL`
    )
    .all(projectId);

  const now = Date.now();
  for (const m of mags) {
    if (m.status === 'Published' && m.publishing_mode === 'live_on_save') {
      const chapters = getMagazineChapters(m.id, false);
      const draftData = JSON.parse(m.draft_json);
      const pubPayload = { ...draftData, chapters };
      const newHash = computeHash({ pubPayload, chapters: chapters.map((c) => ({ id: c.id, v: c.version, u: c.updatedAt })) });
      const nextVer = (m.version || 1) + 1;
      db.prepare(`UPDATE magazines SET published_json = ?, version = ?, content_hash = ?, updated_at = ? WHERE id = ?`).run(
        JSON.stringify(pubPayload),
        nextVer,
        newHash,
        now,
        m.id
      );
      broadcastMagazineUpdate({ magazineId: m.id, version: nextVer, contentHash: newHash, updatedAt: now });
    } else {
      // Draft, preview, then publish: record pending change on magazine without altering live front end
      if (changeSummary) recordPendingChange(m.id, changeSummary);
    }
  }
}

// =========================================================================
// PART 1: PUBLIC READ-ONLY API (NO LOGIN, GET ONLY, NO DRAFTS)
// =========================================================================
app.get('/api/public/events', subscribeSse);

app.get('/api/public/settings', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  const row = db.prepare(`SELECT value_json FROM settings WHERE key = 'global'`).get();
  const parsed = row ? JSON.parse(row.value_json) : {};
  const urlInfo = resolvePublicBaseUrl(parsed);
  res.json({
    ...parsed,
    resolvedPublicBaseUrl: urlInfo.publicBaseUrl,
    publicUrlIsLocal: urlInfo.isLocalOrPrivate,
  });
});

app.get('/api/public/magazines', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  const rows = db
    .prepare(
      `SELECT id, name, month, year, description, published_json, version, content_hash, updated_at
       FROM magazines
       WHERE status = 'Published' AND deleted_at IS NULL AND published_json IS NOT NULL
       ORDER BY sort_order ASC, year DESC, updated_at DESC`
    )
    .all();

  const items = rows.map((r) => {
    const pub = JSON.parse(r.published_json);
    const chCount = Array.isArray(pub.chapters)
      ? pub.chapters.length
      : db
          .prepare(
            `SELECT COUNT(*) as cnt FROM magazine_chapters mc
             JOIN projects p ON p.id = mc.project_id
             WHERE mc.magazine_id = ? AND mc.hidden = 0 AND p.deleted_at IS NULL`
          )
          .get(r.id).cnt;

    return {
      id: r.id,
      slug: getMagazineSlug(pub, r.id),
      name: pub.name || r.name,
      month: pub.month || r.month,
      year: pub.year || r.year,
      description: pub.description || r.description || '',
      coverImage: pub.coverImage || '/images/static-cover-image.jpg',
      frontCoverImage: pub.frontCoverImage || '/images/robot-cover-photo.jpg',
      frontCoverFocalX: pub.frontCoverFocalX ?? 50,
      frontCoverFocalY: pub.frontCoverFocalY ?? 50,
      issuePageEnabled: Boolean(pub.issuePageEnabled),
      issueButtonLabel: pub.issueButtonLabel || 'View Issue',
      volume: pub.volume || '1',
      issueNumber: pub.issueNumber || '1',
      coverCaption: pub.coverCaption || '',
      projectCount: chCount,
      version: r.version,
      contentHash: r.content_hash,
      updatedAt: r.updated_at,
    };
  });

  const etag = `"${computeHash(items)}"`;
  res.setHeader('ETag', etag);
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  res.json({ magazines: items });
});

function findMagazineByIdOrSlug(idOrSlug) {
  const direct = db.prepare(`SELECT * FROM magazines WHERE id = ? AND deleted_at IS NULL`).get(idOrSlug);
  if (direct) return direct;
  const all = db.prepare(`SELECT * FROM magazines WHERE deleted_at IS NULL`).all();
  return (
    all.find((r) => {
      const pub = r.published_json ? JSON.parse(r.published_json) : null;
      const draft = r.draft_json ? JSON.parse(r.draft_json) : null;
      return getMagazineSlug(pub || draft, r.id) === idOrSlug;
    }) || null
  );
}

app.get('/api/public/magazines/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  const { id } = req.params;
  const previewToken = req.query.preview;

  const row = findMagazineByIdOrSlug(id);
  if (!row) return res.status(404).json({ error: 'Magazine not found' });

  const isPreview = Boolean(previewToken && verifyPreviewToken(String(previewToken), row.id));
  if (!isPreview && (row.status !== 'Published' || !row.published_json)) {
    return res.status(404).json({ error: 'Magazine is not published' });
  }

  const magazineData = JSON.parse(isPreview ? row.draft_json : row.published_json);
  const chapters = isPreview
    ? getMagazineChapters(row.id, false)
    : Array.isArray(magazineData.chapters)
    ? magazineData.chapters
    : getMagazineChapters(row.id, false);
  const cleanMagazine = { ...magazineData };
  delete cleanMagazine.chapters;
  const etag = `"${row.content_hash}-${chapters.map((c) => c.version).join('.')}"`;
  res.setHeader('ETag', etag);
  if (!isPreview && req.headers['if-none-match'] === etag) return res.status(304).end();

  res.json({
    magazine: {
      ...cleanMagazine,
      id: row.id,
      slug: getMagazineSlug(cleanMagazine, row.id),
      status: row.status,
      version: row.version,
      contentHash: row.content_hash,
      updatedAt: row.updated_at,
    },
    chapters,
    isPreview,
  });
});

app.get('/api/public/magazines/:id/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  const row = findMagazineByIdOrSlug(req.params.id);
  if (!row || row.status !== 'Published') return res.status(404).json({ error: 'Not found' });
  res.json({ version: row.version, contentHash: row.content_hash, updatedAt: row.updated_at });
});

// =========================================================================
// PART 2: ADMIN AUTHENTICATION
// =========================================================================
app.post('/api/admin/auth/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const result = authenticateCredentials(email, password);
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  const token = signSessionToken(result.user);
  const csrfToken = setSessionCookies(res, token);
  logActivity(result.user, 'login', 'auth', result.user.id);
  res.json({ user: result.user, csrfToken });
});

app.post('/api/admin/auth/logout', (req, res) => {
  clearSessionCookies(res);
  res.json({ ok: true });
});

app.get('/api/admin/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user, csrfToken: req.cookies?.mag_admin_csrf || '' });
});

app.post('/api/admin/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!row || !bcrypt.compareSync(String(currentPassword || ''), row.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  const nextHash = bcrypt.hashSync(String(newPassword), 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, req.user.id);
  logActivity(req.user, 'change_password', 'user', req.user.id);
  res.json({ ok: true });
});

// =========================================================================
// ADMIN DASHBOARD & USERS
// =========================================================================
app.get('/api/admin/dashboard', requireAuth, (_req, res) => {
  const totalMagazines = db.prepare('SELECT COUNT(*) as c FROM magazines WHERE deleted_at IS NULL').get().c;
  const publishedMagazines = db.prepare("SELECT COUNT(*) as c FROM magazines WHERE deleted_at IS NULL AND status = 'Published'").get().c;
  const draftMagazines = db.prepare("SELECT COUNT(*) as c FROM magazines WHERE deleted_at IS NULL AND status = 'Draft'").get().c;
  const totalProjects = db.prepare('SELECT COUNT(*) as c FROM projects WHERE deleted_at IS NULL').get().c;
  const trashCount =
    db.prepare('SELECT COUNT(*) as c FROM magazines WHERE deleted_at IS NOT NULL').get().c +
    db.prepare('SELECT COUNT(*) as c FROM projects WHERE deleted_at IS NOT NULL').get().c;
  const recentActivity = db.prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 12').all();

  res.json({
    counts: { totalMagazines, publishedMagazines, draftMagazines, totalProjects, trashCount },
    recentActivity: recentActivity.map((a) => ({ ...a, details: JSON.parse(a.details_json || '{}') })),
  });
});

app.get('/api/admin/users', requireAuth, requireRole('Admin'), (_req, res) => {
  const users = db.prepare('SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC').all();
  res.json({ users });
});

app.post('/api/admin/users', requireAuth, requireRole('Admin'), (req, res) => {
  const { email, name, password, role = 'Editor' } = req.body || {};
  if (!email || !password || String(password).length < 8) {
    return res.status(400).json({ error: 'Valid email and password (min 8 chars) required.' });
  }
  if (!['Admin', 'Editor', 'Viewer'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (exists) return res.status(409).json({ error: 'User with this email already exists.' });

  const id = `usr-${Date.now()}`;
  const hash = bcrypt.hashSync(String(password), 10);
  db.prepare('INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    cleanEmail,
    name || cleanEmail.split('@')[0],
    hash,
    role,
    Date.now()
  );
  logActivity(req.user, 'create_user', 'user', id, { email: cleanEmail, role });
  res.status(201).json({ id, email: cleanEmail, name, role });
});

app.delete('/api/admin/users/:id', requireAuth, requireRole('Admin'), (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete your own account.' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  logActivity(req.user, 'delete_user', 'user', req.params.id);
  res.json({ ok: true });
});

// =========================================================================
// ADMIN MAGAZINES
// =========================================================================
app.get('/api/admin/magazines', requireAuth, (req, res) => {
  const { status, month, year, q, trash } = req.query;
  const rows = db
    .prepare(
      trash === '1'
        ? 'SELECT * FROM magazines WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC'
        : 'SELECT * FROM magazines WHERE deleted_at IS NULL ORDER BY sort_order ASC, year DESC, updated_at DESC'
    )
    .all();

  const list = rows
    .map((r) => {
      const draft = JSON.parse(r.draft_json);
      const chCount = db.prepare('SELECT COUNT(*) as c FROM magazine_chapters WHERE magazine_id = ?').get(r.id).c;
      const diff = computeMagazineDiff(r);
      return {
        ...draft,
        id: r.id,
        status: r.status,
        publishingMode: r.publishing_mode,
        scheduledAt: r.scheduled_at,
        sortOrder: r.sort_order || 0,
        unpublishedCount: diff.unpublishedCount,
        unpublishedChanges: diff.changes,
        deletedAt: r.deleted_at,
        version: r.version,
        contentHash: r.content_hash,
        projectCount: chCount,
        previewToken: signPreviewToken(r.id),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    })
    .filter((m) => {
      if (status && status !== 'All' && m.status !== status) return false;
      if (month && month !== 'All' && m.month !== month) return false;
      if (year && year !== 'All' && String(m.year) !== String(year)) return false;
      if (q && !`${m.name} ${m.month} ${m.year} ${m.description || ''}`.toLowerCase().includes(String(q).toLowerCase())) {
        return false;
      }
      return true;
    });

  res.json({ magazines: list });
});

app.put('/api/admin/magazines/reorder', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const { orderedIds = [] } = req.body || {};
  const stmt = db.prepare('UPDATE magazines SET sort_order = ? WHERE id = ?');
  orderedIds.forEach((id, idx) => stmt.run(idx + 1, id));
  logActivity(req.user, 'reorder', 'magazine_library', '', { count: orderedIds.length });
  res.json({ ok: true });
});

app.get('/api/admin/magazines/:id', requireAuth, (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const draft = JSON.parse(r.draft_json);
  const chapters = getMagazineChapters(r.id, true);
  const diff = computeMagazineDiff(r);
  res.json({
    magazine: {
      ...draft,
      id: r.id,
      status: r.status,
      publishingMode: r.publishing_mode,
      scheduledAt: r.scheduled_at,
      unpublishedCount: diff.unpublishedCount,
      unpublishedChanges: diff.changes,
      version: r.version,
      contentHash: r.content_hash,
      previewToken: signPreviewToken(r.id),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    },
    chapters,
    diff,
  });
});

app.get('/api/admin/magazines/:id/diff', requireAuth, (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  res.json(computeMagazineDiff(r));
});

app.post('/api/admin/magazines', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const now = Date.now();
  const body = req.body || {};
  const id = body.id || `mag-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const magObj = {
    id,
    name: String(body.name || 'AI Innovation').trim(),
    month: body.month || 'February',
    year: Number(body.year) || new Date().getFullYear(),
    description: body.description || '',
    coverImage: body.coverImage || '/images/static-cover-image.jpg',
    frontCoverImage: body.frontCoverImage || '/images/robot-cover-photo.jpg',
    frontCoverFocalX: body.frontCoverFocalX ?? 50,
    frontCoverFocalY: body.frontCoverFocalY ?? 50,
    showTitleOnCover: Boolean(body.showTitleOnCover),
    backCoverImage: body.backCoverImage || '/images/campus-thankyou.jpg',
    backCoverFocalX: body.backCoverFocalX ?? 50,
    backCoverFocalY: body.backCoverFocalY ?? 45,
    showBackCoverChip: Boolean(body.showBackCoverChip),
    showBackCoverQr: Boolean(body.showBackCoverQr),
    showBackCoverAbout: Boolean(body.showBackCoverAbout),
    thankYouImage: body.thankYouImage || '/images/campus-thankyou.jpg',
    editorNote: body.editorNote || '',
    editorSignatureName: body.editorSignatureName || '',
    editorSignatureDesignation: body.editorSignatureDesignation || '',
    chapterStart: body.chapterStart || 'new-page',
    contributorsPage: body.contributorsPage !== false,
    allowTextCopy: body.allowTextCopy !== false,
    protectImages: Boolean(body.protectImages),
    accentColor: body.accentColor || '#F26522',
    department: body.department || 'CSE-AIML',
    leadership: Array.isArray(body.leadership) ? body.leadership : [],
    createdAt: now,
    updatedAt: now,
  };
  const hash = computeHash(magObj);
  const pubMode = body.publishingMode === 'live_on_save' ? 'live_on_save' : 'draft_publish';
  db.prepare(
    `INSERT INTO magazines (id, name, month, year, description, status, publishing_mode, draft_json, version, content_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Draft', ?, ?, 1, ?, ?, ?)`
  ).run(id, magObj.name, magObj.month, magObj.year, magObj.description, pubMode, JSON.stringify(magObj), hash, now, now);

  logActivity(req.user, 'create', 'magazine', id, { name: magObj.name, month: magObj.month, year: magObj.year });
  res.status(201).json({ magazine: { ...magObj, status: 'Draft', publishingMode: pubMode, version: 1 } });
});

app.put('/api/admin/magazines/:id', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });

  const body = req.body || {};
  if (body.expectedVersion && Number(body.expectedVersion) !== r.version) {
    return res.status(409).json({
      error: 'Conflict: magazine was modified in another session.',
      serverVersion: r.version,
      serverData: JSON.parse(r.draft_json),
    });
  }

  const now = Date.now();
  const prevDraft = JSON.parse(r.draft_json);
  const nextDraft = {
    ...prevDraft,
    ...body,
    id: r.id,
    updatedAt: now,
  };
  delete nextDraft.expectedVersion;
  delete nextDraft.saveMode;

  const pubMode = body.publishingMode || r.publishing_mode || 'draft_publish';
  const isLiveSave = pubMode === 'live_on_save' && r.status === 'Published' && body.saveMode !== 'draft_only';
  const chapters = isLiveSave ? getMagazineChapters(r.id, false) : null;
  const nextPubJson = isLiveSave ? JSON.stringify({ ...nextDraft, chapters }) : r.published_json;
  const nextVer = r.version + 1;
  const nextHash = computeHash(nextDraft);

  db.prepare(
    `UPDATE magazines SET name = ?, month = ?, year = ?, description = ?, publishing_mode = ?, draft_json = ?, published_json = ?, version = ?, content_hash = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextDraft.name || r.name,
    nextDraft.month || r.month,
    Number(nextDraft.year || r.year),
    nextDraft.description || '',
    pubMode,
    JSON.stringify(nextDraft),
    nextPubJson,
    nextVer,
    nextHash,
    now,
    r.id
  );

  if (isLiveSave) {
    broadcastMagazineUpdate({ magazineId: r.id, version: nextVer, contentHash: nextHash, updatedAt: now });
  } else {
    recordPendingChange(r.id, `Updated magazine settings (${nextDraft.name})`);
  }
  logActivity(req.user, isLiveSave ? 'save_live' : 'save_draft', 'magazine', r.id, { name: nextDraft.name });
  res.json({
    magazine: { ...nextDraft, status: r.status, publishingMode: pubMode, version: nextVer, contentHash: nextHash },
    liveUpdated: isLiveSave,
  });
});

app.post('/api/admin/magazines/:id/publish', requireAuth, requireRole('Admin'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const now = Date.now();
  const draft = JSON.parse(r.draft_json);
  const chapters = getMagazineChapters(r.id, false);
  const pubPayload = { ...draft, chapters };
  const nextVer = r.version + 1;
  const nextHash = computeHash(pubPayload);

  db.prepare(
    `UPDATE magazines SET status = 'Published', published_json = ?, scheduled_at = NULL, pending_changes_json = '[]', version = ?, content_hash = ?, updated_at = ? WHERE id = ?`
  ).run(JSON.stringify(pubPayload), nextVer, nextHash, now, r.id);

  broadcastMagazineUpdate({ magazineId: r.id, version: nextVer, contentHash: nextHash, updatedAt: now });
  logActivity(req.user, 'publish', 'magazine', r.id, { name: r.name, chapterCount: chapters.length });
  res.json({ ok: true, status: 'Published', version: nextVer });
});

app.post('/api/admin/magazines/:id/schedule', requireAuth, requireRole('Admin'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const scheduledAt = req.body?.scheduledAt ? Number(new Date(req.body.scheduledAt).getTime()) : null;
  db.prepare('UPDATE magazines SET scheduled_at = ? WHERE id = ?').run(scheduledAt, r.id);
  logActivity(req.user, 'schedule_publish', 'magazine', r.id, { scheduledAt });
  res.json({ ok: true, scheduledAt });
});

app.post('/api/admin/magazines/:id/discard-draft', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r || !r.published_json) {
    return res.status(400).json({ error: 'No published live version to revert to.' });
  }
  const pub = JSON.parse(r.published_json);
  const pubChapters = Array.isArray(pub.chapters) ? pub.chapters : [];
  const cleanDraft = { ...pub };
  delete cleanDraft.chapters;

  const now = Date.now();
  const nextVer = r.version + 1;
  db.prepare(
    `UPDATE magazines SET name = ?, month = ?, year = ?, description = ?, draft_json = ?, pending_changes_json = '[]', version = ?, content_hash = ?, updated_at = ? WHERE id = ?`
  ).run(
    cleanDraft.name || r.name,
    cleanDraft.month || r.month,
    Number(cleanDraft.year || r.year),
    cleanDraft.description || '',
    JSON.stringify(cleanDraft),
    nextVer,
    computeHash(cleanDraft),
    now,
    r.id
  );

  // Restore chapter order from published snapshot
  if (pubChapters.length > 0) {
    db.prepare('DELETE FROM magazine_chapters WHERE magazine_id = ?').run(r.id);
    const ins = db.prepare('INSERT OR IGNORE INTO magazine_chapters (magazine_id, project_id, sort_order, hidden) VALUES (?, ?, ?, 0)');
    pubChapters.forEach((ch, idx) => ins.run(r.id, ch.id, idx + 1));
  }

  logActivity(req.user, 'discard_draft', 'magazine', r.id);
  res.json({ ok: true });
});

app.post('/api/admin/magazines/:id/unpublish', requireAuth, requireRole('Admin'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const now = Date.now();
  const nextVer = r.version + 1;
  db.prepare(`UPDATE magazines SET status = 'Draft', version = ?, updated_at = ? WHERE id = ?`).run(nextVer, now, r.id);

  broadcastMagazineUpdate({ magazineId: r.id, status: 'Draft', version: nextVer, updatedAt: now });
  logActivity(req.user, 'unpublish', 'magazine', r.id, { name: r.name });
  res.json({ ok: true, status: 'Draft' });
});

app.put('/api/admin/magazines/:id/chapters', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const { items = [], summary = 'Reordered / updated chapters' } = req.body || {}; // [{ projectId, hidden }]
  const delStmt = db.prepare('DELETE FROM magazine_chapters WHERE magazine_id = ?');
  const insStmt = db.prepare('INSERT INTO magazine_chapters (magazine_id, project_id, sort_order, hidden) VALUES (?, ?, ?, ?)');
  delStmt.run(r.id);
  items.forEach((it, idx) => {
    insStmt.run(r.id, it.projectId, idx + 1, it.hidden ? 1 : 0);
  });

  const now = Date.now();
  const nextVer = r.version + 1;
  const nextHash = computeHash({ items, now });
  db.prepare('UPDATE magazines SET version = ?, content_hash = ?, updated_at = ? WHERE id = ?').run(nextVer, nextHash, now, r.id);

  if (r.status === 'Published' && r.publishing_mode === 'live_on_save') {
    const chapters = getMagazineChapters(r.id, false);
    const pubPayload = { ...JSON.parse(r.draft_json), chapters };
    db.prepare('UPDATE magazines SET published_json = ? WHERE id = ?').run(JSON.stringify(pubPayload), r.id);
    broadcastMagazineUpdate({ magazineId: r.id, version: nextVer, contentHash: nextHash, updatedAt: now });
  } else {
    recordPendingChange(r.id, summary);
  }
  logActivity(req.user, 'reorder_chapters', 'magazine', r.id, { count: items.length });
  res.json({ ok: true, chapters: getMagazineChapters(r.id, true) });
});

app.post('/api/admin/magazines/:id/duplicate', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const now = Date.now();
  const newId = `mag-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const draft = JSON.parse(r.draft_json);
  draft.id = newId;
  draft.name = `${draft.name} (Copy)`;
  draft.createdAt = now;
  draft.updatedAt = now;
  db.prepare(
    `INSERT INTO magazines (id, name, month, year, description, status, publishing_mode, draft_json, version, content_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Draft', ?, ?, 1, ?, ?, ?)`
  ).run(newId, draft.name, draft.month, draft.year, draft.description || '', r.publishing_mode, JSON.stringify(draft), computeHash(draft), now, now);

  const chRows = db.prepare('SELECT * FROM magazine_chapters WHERE magazine_id = ?').all(r.id);
  const ins = db.prepare('INSERT INTO magazine_chapters (magazine_id, project_id, sort_order, hidden) VALUES (?, ?, ?, ?)');
  for (const ch of chRows) ins.run(newId, ch.project_id, ch.sort_order, ch.hidden);

  logActivity(req.user, 'duplicate', 'magazine', newId, { from: r.id });
  res.status(201).json({ id: newId });
});

app.delete('/api/admin/magazines/:id', requireAuth, requireRole('Admin'), (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  if (req.query.forever === '1') {
    db.prepare('DELETE FROM magazines WHERE id = ?').run(r.id);
    logActivity(req.user, 'delete_forever', 'magazine', r.id);
  } else {
    db.prepare('UPDATE magazines SET deleted_at = ?, status = ? WHERE id = ?').run(Date.now(), 'Archived', r.id);
    broadcastMagazineUpdate({ magazineId: r.id, deleted: true });
    logActivity(req.user, 'trash', 'magazine', r.id);
  }
  res.json({ ok: true });
});

app.post('/api/admin/magazines/:id/restore', requireAuth, requireRole('Admin'), (req, res) => {
  db.prepare("UPDATE magazines SET deleted_at = NULL, status = 'Draft' WHERE id = ?").run(req.params.id);
  logActivity(req.user, 'restore', 'magazine', req.params.id);
  res.json({ ok: true });
});

app.get('/api/admin/magazines/:id/export-json', requireAuth, (req, res) => {
  const r = db.prepare('SELECT * FROM magazines WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Magazine not found' });
  const chapters = getMagazineChapters(r.id, true);
  res.json({ magazine: JSON.parse(r.draft_json), chapters, exportedAt: Date.now() });
});

// =========================================================================
// ADMIN PROJECTS (CHAPTERS) + DOCUMENT-ORDER DOCX IMPORT
// =========================================================================
app.get('/api/admin/projects', requireAuth, (req, res) => {
  const { q, department, status, trash } = req.query;
  const rows = db
    .prepare(
      trash === '1'
        ? 'SELECT * FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC'
        : 'SELECT * FROM projects WHERE deleted_at IS NULL ORDER BY updated_at DESC'
    )
    .all();

  const items = rows
    .map((r) => {
      const p = hydrateProjectRow(r);
      const mags = db
        .prepare('SELECT m.id, m.name, m.month, m.year, m.status FROM magazine_chapters mc JOIN magazines m ON m.id = mc.magazine_id WHERE mc.project_id = ?')
        .all(r.id);
      return { ...p, magazines: mags };
    })
    .filter((p) => {
      if (department && department !== 'All' && p.department !== department) return false;
      if (status && status !== 'All' && p.status !== status) return false;
      if (q && !`${p.title} ${p.author} ${p.department}`.toLowerCase().includes(String(q).toLowerCase())) return false;
      return true;
    });

  res.json({ projects: items });
});

app.post('/api/admin/projects/parse-docx', requireAuth, requireRole('Admin', 'Editor'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!['.docx', '.pdf'].includes(ext)) {
      return res.status(400).json({ error: 'Only .docx and .pdf files are allowed' });
    }

    // Store original file safely (no execution)
    const docsDir = path.join(UPLOAD_DIR, 'docs');
    const safeName = `${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storedPath = path.join(docsDir, safeName);
    fs.writeFileSync(storedPath, req.file.buffer);

    if (ext === '.docx') {
      const parsed = await parseDocxInDocumentOrder(req.file.buffer, req.file.originalname);
      return res.json({
        parsed: { ...parsed, originalFilePath: `/uploads/docs/${safeName}` },
        report: parsed.report,
      });
    }

    const parsedPdf = await parsePdfInReadingOrder(req.file.buffer, req.file.originalname);
    return res.json({
      parsed: { ...parsedPdf, originalFilePath: `/uploads/docs/${safeName}` },
      report: parsedPdf.report,
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to parse document' });
  }
});

app.post('/api/admin/projects', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const now = Date.now();
  const body = req.body || {};
  const id = body.id || `proj-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const sections = Array.isArray(body.sections) ? body.sections : [];
  const blocks = sanitizeProjectBlocks(sections.length ? flattenSectionsToBlocks(sections) : body.blocks || []);

  db.prepare(
    `INSERT INTO projects (id, title, author, roll_no, department, tags_json, status, cover_logo, thumbnail, at_a_glance_json, pull_quote, sections_json, blocks_json, source_file_name, original_file_path, original_snapshot_json, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(
    id,
    String(body.title || 'Untitled Project').trim(),
    body.author || '',
    body.rollNo || '',
    body.department || 'AI & ML',
    JSON.stringify(body.tags || []),
    body.status || 'Ready',
    body.coverLogo || body.thumbnail || '',
    body.thumbnail || '',
    JSON.stringify(body.atAGlance || null),
    body.pullQuote || '',
    JSON.stringify(sections),
    JSON.stringify(blocks),
    body.sourceFileName || '',
    body.originalFilePath || '',
    JSON.stringify({ title: body.title, sections, blocks }),
    now,
    now
  );

  // Version 1 snapshot
  db.prepare(
    `INSERT INTO project_versions (id, project_id, version_num, summary, edited_by, snapshot_json, created_at)
     VALUES (?, ?, 1, 'Initial import / creation', ?, ?, ?)`
  ).run(`ver-${now}`, id, req.user.email, JSON.stringify({ title: body.title, sections, blocks }), now);

  if (body.magazineId) {
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM magazine_chapters WHERE magazine_id = ?').get(body.magazineId).m;
    db.prepare('INSERT OR IGNORE INTO magazine_chapters (magazine_id, project_id, sort_order, hidden) VALUES (?, ?, ?, 0)').run(
      body.magazineId,
      id,
      maxOrder + 1
    );
    touchPublishedMagazinesForProject(id, `Added project: "${String(body.title || 'Untitled').trim()}"`);
  }

  logActivity(req.user, 'create', 'project', id, { title: body.title });
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.status(201).json({ project: hydrateProjectRow(row) });
});

app.get('/api/admin/projects/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Project not found' });
  const versions = db
    .prepare('SELECT id, version_num, summary, edited_by, created_at FROM project_versions WHERE project_id = ? ORDER BY version_num DESC LIMIT 30')
    .all(row.id);
  const magazines = db
    .prepare('SELECT m.id, m.name, m.month, m.year, m.status FROM magazine_chapters mc JOIN magazines m ON m.id = mc.magazine_id WHERE mc.project_id = ?')
    .all(row.id);
  res.json({ project: hydrateProjectRow(row), versions, magazines });
});

app.put('/api/admin/projects/:id', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Project not found' });

  const body = req.body || {};
  if (body.expectedVersion && Number(body.expectedVersion) !== row.version) {
    return res.status(409).json({
      error: 'Conflict: another editor saved a newer version of this project.',
      serverVersion: row.version,
      serverProject: hydrateProjectRow(row),
    });
  }

  const now = Date.now();
  const sections = Array.isArray(body.sections) ? body.sections : JSON.parse(row.sections_json || '[]');
  const sanitizedSections = sections.map((s) => ({ ...s, blocks: sanitizeProjectBlocks(s.blocks || []) }));
  const blocks = sanitizedSections.length
    ? flattenSectionsToBlocks(sanitizedSections)
    : sanitizeProjectBlocks(body.blocks || JSON.parse(row.blocks_json || '[]'));

  const prevGlance = JSON.parse(row.at_a_glance_json || 'null') || {};
  const prevMeta = prevGlance.__meta || {};
  const nextGlanceBase = body.atAGlance !== undefined ? (body.atAGlance || {}) : { ...prevGlance };
  delete nextGlanceBase.__meta;
  const nextGlanceStored = {
    ...nextGlanceBase,
    __meta: {
      summary: body.summary !== undefined ? body.summary : prevMeta.summary || '',
      kicker: body.kicker !== undefined ? body.kicker : prevMeta.kicker || '',
      sidebarBox: body.sidebarBox !== undefined ? body.sidebarBox : prevMeta.sidebarBox || null,
    },
  };

  const nextVer = row.version + 1;
  db.prepare(
    `UPDATE projects SET title = ?, author = ?, roll_no = ?, department = ?, tags_json = ?, status = ?, cover_logo = ?, thumbnail = ?, at_a_glance_json = ?, pull_quote = ?, sections_json = ?, blocks_json = ?, version = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    body.title ?? row.title,
    body.author ?? row.author,
    body.rollNo ?? row.roll_no,
    body.department ?? row.department,
    JSON.stringify(body.tags ?? JSON.parse(row.tags_json || '[]')),
    body.status ?? row.status,
    body.coverLogo ?? row.cover_logo,
    body.thumbnail ?? row.thumbnail,
    JSON.stringify(nextGlanceStored),
    body.pullQuote ?? row.pull_quote,
    JSON.stringify(sanitizedSections),
    JSON.stringify(blocks),
    nextVer,
    now,
    row.id
  );

  db.prepare(
    `INSERT INTO project_versions (id, project_id, version_num, summary, edited_by, snapshot_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `ver-${now}-${Math.random().toString(36).slice(2, 5)}`,
    row.id,
    nextVer,
    body.saveSummary || 'Saved changes',
    req.user.email,
    JSON.stringify({ title: body.title ?? row.title, sections: sanitizedSections, blocks }),
    now
  );

  const liveUpdate = body.saveMode === 'live_force';
  touchPublishedMagazinesForProject(row.id, `Edited project: "${body.title ?? row.title}"`);
  logActivity(req.user, 'save_draft', 'project', row.id, { title: body.title ?? row.title });
  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(row.id);
  res.json({ project: hydrateProjectRow(updated), liveUpdated: false });
});

app.post('/api/admin/projects/:id/restore-version/:versionId', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  const ver = db.prepare('SELECT * FROM project_versions WHERE id = ? AND project_id = ?').get(req.params.versionId, req.params.id);
  if (!row || !ver) return res.status(404).json({ error: 'Version not found' });

  const snap = JSON.parse(ver.snapshot_json);
  const now = Date.now();
  const nextVer = row.version + 1;
  db.prepare(
    `UPDATE projects SET title = ?, sections_json = ?, blocks_json = ?, version = ?, updated_at = ? WHERE id = ?`
  ).run(snap.title || row.title, JSON.stringify(snap.sections || []), JSON.stringify(snap.blocks || []), nextVer, now, row.id);

  touchPublishedMagazinesForProject(row.id);
  logActivity(req.user, 'restore_version', 'project', row.id, { versionNum: ver.version_num });
  res.json({ project: hydrateProjectRow(db.prepare('SELECT * FROM projects WHERE id = ?').get(row.id)) });
});

app.post('/api/admin/projects/:id/reimport', requireAuth, requireRole('Admin', 'Editor'), async (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!row || !row.original_file_path) return res.status(404).json({ error: 'Original file not found' });
  const rel = row.original_file_path.replace(/^\/uploads\//, '');
  const fullPath = path.join(UPLOAD_DIR, rel);
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Original file missing on disk' });

  const buf = fs.readFileSync(fullPath);
  const parsed = await parseDocxInDocumentOrder(buf, row.source_file_name || path.basename(fullPath));
  const now = Date.now();
  const nextVer = row.version + 1;
  db.prepare(`UPDATE projects SET sections_json = ?, blocks_json = ?, version = ?, updated_at = ? WHERE id = ?`).run(
    JSON.stringify(parsed.sections),
    JSON.stringify(parsed.blocks),
    nextVer,
    now,
    row.id
  );
  touchPublishedMagazinesForProject(row.id);
  logActivity(req.user, 'reimport', 'project', row.id);
  res.json({ project: hydrateProjectRow(db.prepare('SELECT * FROM projects WHERE id = ?').get(row.id)), report: parsed.report });
});

app.delete('/api/admin/projects/:id', requireAuth, requireRole('Admin'), (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Project not found' });
  if (req.query.forever === '1') {
    db.prepare('DELETE FROM projects WHERE id = ?').run(row.id);
    logActivity(req.user, 'delete_forever', 'project', row.id);
  } else {
    db.prepare('UPDATE projects SET deleted_at = ? WHERE id = ?').run(Date.now(), row.id);
    touchPublishedMagazinesForProject(row.id);
    logActivity(req.user, 'trash', 'project', row.id, { title: row.title });
  }
  res.json({ ok: true });
});

app.post('/api/admin/projects/:id/restore', requireAuth, requireRole('Admin'), (req, res) => {
  db.prepare('UPDATE projects SET deleted_at = NULL WHERE id = ?').run(req.params.id);
  logActivity(req.user, 'restore', 'project', req.params.id);
  res.json({ ok: true });
});

// =========================================================================
// ADMIN MEDIA LIBRARY, SETTINGS & ACTIVITY LOG
// =========================================================================
app.get('/api/admin/media', requireAuth, (_req, res) => {
  const items = db.prepare('SELECT * FROM media ORDER BY created_at DESC').all();
  res.json({ media: items.map((m) => ({ ...m, tags: JSON.parse(m.tags_json || '[]') })) });
});

app.post('/api/admin/media/upload', requireAuth, requireRole('Admin', 'Editor'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) {
    return res.status(400).json({ error: 'Only JPG, PNG, and WebP images are allowed' });
  }
  const sha = crypto.createHash('sha256').update(req.file.buffer).digest('hex').slice(0, 16);
  const ext = path.extname(req.file.originalname).toLowerCase() || '.png';
  const filename = `${sha}-${Date.now()}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, 'media', filename), req.file.buffer);
  const url = `/uploads/media/${filename}`;
  const id = `med-${Date.now()}`;
  db.prepare(
    `INSERT INTO media (id, filename, original_name, mime_type, size_bytes, sha256, url, tags_json, enhanced, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '["uploaded"]', 0, ?)`
  ).run(id, filename, req.file.originalname, req.file.mimetype, req.file.size, sha, url, Date.now());
  logActivity(req.user, 'upload_media', 'media', id, { originalName: req.file.originalname });
  res.status(201).json({ id, url, filename });
});

app.delete('/api/admin/media/:id', requireAuth, requireRole('Admin'), (req, res) => {
  const m = db.prepare('SELECT * FROM media WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Media not found' });
  const inUseProjects = db
    .prepare('SELECT id, title FROM projects WHERE deleted_at IS NULL AND (blocks_json LIKE ? OR thumbnail = ? OR cover_logo = ?)')
    .all(`%${m.url}%`, m.url, m.url);
  if (inUseProjects.length > 0) {
    return res.status(409).json({
      error: 'Cannot delete media while it is used by projects.',
      uses: inUseProjects,
    });
  }
  db.prepare('DELETE FROM media WHERE id = ?').run(m.id);
  const fullPath = path.join(UPLOAD_DIR, 'media', m.filename);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  logActivity(req.user, 'delete_media', 'media', m.id);
  res.json({ ok: true });
});

app.get('/api/admin/settings', requireAuth, (_req, res) => {
  const row = db.prepare(`SELECT value_json FROM settings WHERE key = 'global'`).get();
  const parsed = row ? JSON.parse(row.value_json) : {};
  const urlInfo = resolvePublicBaseUrl(parsed);
  res.json({
    ...parsed,
    resolvedPublicBaseUrl: urlInfo.publicBaseUrl,
    publicUrlIsConfigured: urlInfo.isConfigured,
    publicUrlIsLocal: urlInfo.isLocalOrPrivate,
    publicUrlSource: urlInfo.source,
    lanIp: urlInfo.lanIp || getLanIp(),
  });
});

app.post('/api/admin/test-public-url', requireAuth, async (req, res) => {
  const url = String(req.body?.url || '').trim().replace(/\/+$/, '');
  if (!url) {
    return res.json({ ok: false, isLocalOrPrivate: true, message: 'No URL entered.' });
  }
  const localWarn = isLocalOrPrivateUrl(url);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    return res.json({
      ok: resp.ok,
      status: resp.status,
      isLocalOrPrivate: localWarn,
      message: localWarn
        ? `Reachable (HTTP ${resp.status}), but this is a localhost/private address — phones outside your Wi-Fi cannot open it.`
        : `Reachable (HTTP ${resp.status}) and publicly routable!`,
    });
  } catch (err) {
    return res.json({
      ok: false,
      isLocalOrPrivate: localWarn,
      message: `Could not reach ${url}: ${err?.message || 'connection failed'}`,
    });
  }
});

app.put('/api/admin/settings', requireAuth, requireRole('Admin'), (req, res) => {
  const now = Date.now();
  const row = db.prepare(`SELECT value_json FROM settings WHERE key = 'global'`).get();
  const prev = row ? JSON.parse(row.value_json) : {};
  const next = { ...prev, ...(req.body || {}) };
  db.prepare(`INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES ('global', ?, ?)`).run(
    JSON.stringify(next),
    now
  );
  broadcastMagazineUpdate({ type: 'settings_updated', updatedAt: now });
  logActivity(req.user, 'update_settings', 'settings', 'global');
  res.json(next);
});

app.get('/api/admin/activity', requireAuth, (req, res) => {
  const { action } = req.query;
  const rows = action
    ? db.prepare('SELECT * FROM activity_log WHERE action = ? ORDER BY created_at DESC LIMIT 100').all(action)
    : db.prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 100').all();
  res.json({
    activity: rows.map((a) => ({ ...a, details: JSON.parse(a.details_json || '{}') })),
  });
});

// One-time migration endpoint for legacy IndexedDB data
app.post('/api/admin/migrate-legacy', requireAuth, requireRole('Admin', 'Editor'), (req, res) => {
  const { magazines = [], chapters = [], customLogoSrc = '' } = req.body || {};
  const backupPath = path.resolve('./server/data/legacy-backup.json');
  fs.writeFileSync(backupPath, JSON.stringify({ migratedAt: Date.now(), magazines, chapters }, null, 2));

  const now = Date.now();
  let migratedMags = 0;
  let migratedChapters = 0;

  for (const m of magazines) {
    const existing = db.prepare('SELECT id FROM magazines WHERE id = ?').get(m.id);
    if (!existing) {
      const magData = { ...m, status: 'Published', publishingMode: 'live_on_save' };
      db.prepare(
        `INSERT INTO magazines (id, name, month, year, description, status, publishing_mode, draft_json, published_json, version, content_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Published', 'live_on_save', ?, ?, 1, ?, ?, ?)`
      ).run(
        m.id,
        m.name || 'AI Innovation',
        m.month || 'January',
        Number(m.year) || 2027,
        m.description || '',
        JSON.stringify(magData),
        JSON.stringify(magData),
        computeHash(magData),
        m.createdAt || now,
        now
      );
      migratedMags += 1;
    }
  }

  for (const ch of chapters) {
    const existing = db.prepare('SELECT id FROM projects WHERE id = ?').get(ch.id);
    if (!existing) {
      db.prepare(
        `INSERT INTO projects (id, title, author, roll_no, department, tags_json, status, cover_logo, thumbnail, at_a_glance_json, pull_quote, sections_json, blocks_json, source_file_name, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Ready', ?, ?, ?, ?, '[]', ?, ?, 1, ?, ?)`
      ).run(
        ch.id,
        ch.title || 'Untitled Chapter',
        ch.author || '',
        ch.rollNo || '',
        ch.department || 'AI & ML',
        JSON.stringify(ch.tags || []),
        ch.coverLogo || '',
        ch.thumbnail || '',
        JSON.stringify(ch.atAGlance || null),
        ch.pullQuote || '',
        JSON.stringify(ch.blocks || []),
        ch.sourceFileName || '',
        ch.createdAt || now,
        now
      );
      if (ch.magazineId) {
        db.prepare('INSERT OR IGNORE INTO magazine_chapters (magazine_id, project_id, sort_order, hidden) VALUES (?, ?, ?, ?)').run(
          ch.magazineId,
          ch.id,
          ch.order || 1,
          ch.hidden ? 1 : 0
        );
      }
      migratedChapters += 1;
    }
  }

  if (customLogoSrc) {
    const row = db.prepare(`SELECT value_json FROM settings WHERE key = 'global'`).get();
    const prev = row ? JSON.parse(row.value_json) : {};
    db.prepare(`INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES ('global', ?, ?)`).run(
      JSON.stringify({ ...prev, customLogoSrc }),
      now
    );
  }

  broadcastMagazineUpdate({ migrated: true });
  logActivity(req.user, 'migrate_legacy', 'system', 'migration', { migratedMags, migratedChapters });
  res.json({ ok: true, migratedMags, migratedChapters });
});

// Background scheduler for Scheduled Publish
setInterval(() => {
  try {
    const now = Date.now();
    const due = db
      .prepare('SELECT * FROM magazines WHERE deleted_at IS NULL AND scheduled_at IS NOT NULL AND scheduled_at <= ?')
      .all(now);
    for (const r of due) {
      const draft = JSON.parse(r.draft_json);
      const chapters = getMagazineChapters(r.id, false);
      const pubPayload = { ...draft, chapters };
      const nextVer = r.version + 1;
      const nextHash = computeHash(pubPayload);
      db.prepare(
        `UPDATE magazines SET status = 'Published', published_json = ?, scheduled_at = NULL, pending_changes_json = '[]', version = ?, content_hash = ?, updated_at = ? WHERE id = ?`
      ).run(JSON.stringify(pubPayload), nextVer, nextHash, now, r.id);
      broadcastMagazineUpdate({ magazineId: r.id, version: nextVer, contentHash: nextHash, updatedAt: now });
      logActivity(null, 'scheduled_publish', 'magazine', r.id, { name: r.name });
    }
  } catch {
    // non-fatal
  }
}, 15000);

// Serve built Public Reader SPA + /m/:slug deep-link fallback when dist/ exists
const distDir = path.resolve('./dist');
const distIndex = path.join(distDir, 'index.html');
if (fs.existsSync(distIndex)) {
  app.use(express.static(distDir));
  app.get(['/m/:slug', '/m/:slug/read', '/m/:slug/c/:chapterId'], (_req, res) => {
    res.sendFile(distIndex);
  });
}

app.listen(PORT, '0.0.0.0', () => {
  const urlInfo = resolvePublicBaseUrl({});
  console.log(`Magazine Backend API running on http://0.0.0.0:${PORT}`);
  if (urlInfo.publicBaseUrl) {
    console.log(`Public QR Base URL: ${urlInfo.publicBaseUrl} (${urlInfo.source})`);
  }
});
