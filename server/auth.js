import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-fallback-secret-change-in-env';
const SESSION_HOURS = Number(process.env.SESSION_HOURS || 8);
const COOKIE_NAME = 'mag_admin_session';
const CSRF_COOKIE = 'mag_admin_csrf';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export function signSessionToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: `${SESSION_HOURS}h` }
  );
}

export function signPreviewToken(magazineId) {
  return jwt.sign({ previewMagazineId: magazineId }, JWT_SECRET, { expiresIn: '2h' });
}

export function verifyPreviewToken(token, magazineId) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded.previewMagazineId === magazineId;
  } catch {
    return false;
  }
}

export function setSessionCookies(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge = SESSION_HOURS * 3600 * 1000;
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge,
    path: '/',
  });
  const csrfToken = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: isProd,
    maxAge,
    path: '/',
  });
  return csrfToken;
}

export function clearSessionCookies(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}

export function authenticateCredentials(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  if (!user) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  const now = Date.now();
  if (user.locked_until && user.locked_until > now) {
    const mins = Math.ceil((user.locked_until - now) / 60000);
    return {
      ok: false,
      status: 423,
      error: `Account temporarily locked after 5 failed attempts. Try again in ${mins} minute(s).`,
    };
  }

  const match = bcrypt.compareSync(String(password || ''), user.password_hash);
  if (!match) {
    const attempts = (user.failed_attempts || 0) + 1;
    const lockedUntil = attempts >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;
    db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(
      lockedUntil ? 0 : attempts,
      lockedUntil,
      user.id
    );
    if (lockedUntil) {
      return {
        ok: false,
        status: 423,
        error: 'Too many failed login attempts. Account locked for 15 minutes.',
      };
    }
    return {
      ok: false,
      status: 401,
      error: `Invalid email or password (${MAX_FAILED_ATTEMPTS - attempts} attempts remaining).`,
    };
  }

  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(user.id);
  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

export function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const dbUser = db.prepare('SELECT id, email, name, role FROM users WHERE id = ?').get(decoded.sub);
    if (!dbUser) {
      return res.status(401).json({ error: 'Session user no longer exists' });
    }
    req.user = dbUser;

    // CSRF protection for mutating requests when cookie session is used
    const method = req.method.toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const cookieCsrf = req.cookies?.[CSRF_COOKIE];
      const headerCsrf = req.get('X-CSRF-Token');
      if (!cookieCsrf || !headerCsrf || cookieCsrf !== headerCsrf) {
        return res.status(403).json({ error: 'Invalid or missing CSRF token' });
      }
    }

    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden: requires ${allowedRoles.join(' or ')} role` });
    }
    next();
  };
}
