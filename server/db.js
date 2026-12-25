import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

const dbPath = path.resolve(process.env.DB_PATH || './server/data/magazine.db');
const uploadDir = path.resolve(process.env.UPLOAD_DIR || './server/uploads');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(path.join(uploadDir, 'media'), { recursive: true });
fs.mkdirSync(path.join(uploadDir, 'docs'), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Editor',
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS magazines (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      month TEXT NOT NULL,
      year INTEGER NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      publishing_mode TEXT NOT NULL DEFAULT 'draft_publish',
      scheduled_at INTEGER DEFAULT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      pending_changes_json TEXT NOT NULL DEFAULT '[]',
      deleted_at INTEGER DEFAULT NULL,
      draft_json TEXT NOT NULL,
      published_json TEXT DEFAULT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      content_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT DEFAULT '',
      roll_no TEXT DEFAULT '',
      department TEXT DEFAULT 'AI & ML',
      tags_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Draft',
      cover_logo TEXT DEFAULT '',
      thumbnail TEXT DEFAULT '',
      at_a_glance_json TEXT DEFAULT 'null',
      pull_quote TEXT DEFAULT '',
      sections_json TEXT NOT NULL DEFAULT '[]',
      blocks_json TEXT NOT NULL DEFAULT '[]',
      source_file_name TEXT DEFAULT '',
      original_file_path TEXT DEFAULT '',
      original_snapshot_json TEXT DEFAULT 'null',
      deleted_at INTEGER DEFAULT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS magazine_chapters (
      magazine_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (magazine_id, project_id),
      FOREIGN KEY (magazine_id) REFERENCES magazines(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_versions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      version_num INTEGER NOT NULL,
      summary TEXT DEFAULT '',
      edited_by TEXT DEFAULT '',
      snapshot_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      url TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      enhanced INTEGER NOT NULL DEFAULT 0,
      width INTEGER DEFAULT 0,
      height INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id TEXT PRIMARY KEY,
      user_id TEXT DEFAULT '',
      user_email TEXT DEFAULT '',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      details_json TEXT DEFAULT '{}',
      created_at INTEGER NOT NULL
    );
  `);

  // Safe schema migrations for existing DBs
  const magCols = db.prepare('PRAGMA table_info(magazines)').all().map((c) => c.name);
  if (!magCols.includes('sort_order')) {
    db.exec('ALTER TABLE magazines ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;');
  }
  if (!magCols.includes('pending_changes_json')) {
    db.exec("ALTER TABLE magazines ADD COLUMN pending_changes_json TEXT NOT NULL DEFAULT '[]';");
  }
  // Ensure default publishing_mode is draft_publish
  db.exec("UPDATE magazines SET publishing_mode = 'draft_publish' WHERE publishing_mode = 'live_on_save';");

  seedInitialData();
}

function getComingJanuaryYear() {
  const now = new Date();
  return now.getMonth() === 0 ? now.getFullYear() : now.getFullYear() + 1;
}

export function computeHash(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);
}

function seedInitialData() {
  const now = Date.now();
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount === 0) {
    const email = (process.env.ADMIN_EMAIL || 'admin@rvrnriuniversity.edu.in').trim().toLowerCase();
    const pass = process.env.ADMIN_PASSWORD || 'ChangeMe@2026!';
    const name = process.env.ADMIN_NAME || 'Chief Administrator';
    const hash = bcrypt.hashSync(pass, 10);
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'Admin', ?)`
    ).run(`usr-${now}`, email, name, hash, now);
  }

  const globalExists = db.prepare(`SELECT key FROM settings WHERE key = 'global'`).get();
  if (!globalExists) {
    const defaultGlobal = {
      collegeName: 'Dr. RVR NRI INSTITUTE OF TECHNOLOGY',
      collegeSubtitle: 'Deemed to be University (u/s 3 of UGC Act, 1956)',
      addressLine1: 'Pothavarappadu (V), Agiripalli (M)',
      addressLine2: 'Vijayawada Rural, Andhra Pradesh-521212',
      contactLine: 'T : 9640334422, E: info@rvrnriuniversity.edu.in',
      website: 'www.rvrnriuniversity.edu.in',
      accentColor: '#F26522',
      headingFont: "Cambria, Georgia, 'Times New Roman', serif",
      bodyFont: 'Arial, Helvetica, sans-serif',
      homeLeftImage: '/images/static-cover-image.jpg',
      defaultFrontCover: '/images/robot-cover-photo.jpg',
      defaultBackCover: '/images/campus-thankyou.jpg',
      customLogoSrc: '',
      footerText: 'Dr. RVR NRI Institute of Technology',
    };
    db.prepare(`INSERT INTO settings (key, value_json, updated_at) VALUES ('global', ?, ?)`).run(
      JSON.stringify(defaultGlobal),
      now
    );
  }

  const magCount = db.prepare('SELECT COUNT(*) as cnt FROM magazines').get().cnt;
  if (magCount === 0) {
    const year = getComingJanuaryYear();
    const defaultMag = {
      id: 'mag-ai-innovation-jan',
      name: 'AI Innovation',
      month: 'January',
      year,
      description: 'Innovative Projects and Research Showcase — Dr. RVR NRI Institute of Technology',
      status: 'Published',
      publishingMode: 'draft_publish',
      coverImage: '/images/static-cover-image.jpg',
      frontCoverImage: '/images/robot-cover-photo.jpg',
      frontCoverFocalX: 50,
      frontCoverFocalY: 50,
      showTitleOnCover: false,
      backCoverImage: '/images/campus-thankyou.jpg',
      backCoverFocalX: 50,
      backCoverFocalY: 45,
      showBackCoverChip: false,
      showBackCoverQr: false,
      showBackCoverAbout: false,
      thankYouImage: '/images/campus-thankyou.jpg',
      thankYouFocalX: 50,
      thankYouFocalY: 45,
      editorNote: '',
      editorSignatureName: '',
      editorSignatureDesignation: '',
      chapterStart: 'new-page',
      contributorsPage: true,
      allowTextCopy: true,
      protectImages: false,
      accentColor: '#F26522',
      department: 'CSE-AIML',
      leadershipPage1Title: 'Guiding Our Innovators',
      leadershipPage2Title: 'Messages from the Management',
      leadership: [],
      createdAt: now,
      updatedAt: now,
    };
    const hash = computeHash(defaultMag);
    db.prepare(
      `INSERT INTO magazines (id, name, month, year, description, status, publishing_mode, draft_json, published_json, version, content_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Published', 'draft_publish', ?, ?, 1, ?, ?, ?)`
    ).run(
      defaultMag.id,
      defaultMag.name,
      defaultMag.month,
      defaultMag.year,
      defaultMag.description,
      JSON.stringify(defaultMag),
      JSON.stringify({ ...defaultMag, chapters: [] }),
      hash,
      now,
      now
    );
  }
}

export function logActivity(user, action, entityType, entityId = '', details = {}) {
  try {
    db.prepare(
      `INSERT INTO activity_log (id, user_id, user_email, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user?.id || '',
      user?.email || 'system',
      action,
      entityType,
      entityId,
      JSON.stringify(details),
      Date.now()
    );
  } catch {
    // non-fatal
  }
}
