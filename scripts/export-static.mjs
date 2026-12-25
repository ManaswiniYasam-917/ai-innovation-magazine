import fs from 'node:fs';
import path from 'node:path';
import { db, initDatabase } from '../server/db.js';

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function exportStaticPublishedSnapshot() {
  initDatabase();
  const outDir = path.resolve('./public/data');
  const publicUploadsDir = path.resolve('./public/uploads/media');
  const serverUploadsDir = path.resolve(process.env.UPLOAD_DIR || './server/uploads', 'media');
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(publicUploadsDir, { recursive: true });

  const settingsRow = db.prepare(`SELECT value_json FROM settings WHERE key = 'global'`).get();
  const settings = settingsRow ? JSON.parse(settingsRow.value_json) : {};

  const rows = db
    .prepare(
      `SELECT id, name, month, year, description, published_json, version, content_hash, updated_at
       FROM magazines
       WHERE status = 'Published' AND deleted_at IS NULL AND published_json IS NOT NULL
       ORDER BY sort_order ASC, year DESC, updated_at DESC`
    )
    .all();

  const magazines = [];
  const details = {};

  for (const r of rows) {
    const pub = JSON.parse(r.published_json);
    const chapters = Array.isArray(pub.chapters) ? pub.chapters : [];
    const cleanMag = { ...pub };
    delete cleanMag.chapters;
    const slug = slugify(cleanMag.slug || `${cleanMag.name || r.name}-${cleanMag.month || r.month}-${cleanMag.year || r.year}`) || r.id;

    // Copy any referenced /uploads/media/* files into public/uploads/media/* so GitHub Pages serves them
    const jsonText = JSON.stringify({ cleanMag, chapters });
    const uploadMatches = jsonText.match(/\/uploads\/media\/[a-zA-Z0-9._-]+/g) || [];
    for (const relUrl of new Set(uploadMatches)) {
      const fname = path.basename(relUrl);
      const src = path.join(serverUploadsDir, fname);
      const dest = path.join(publicUploadsDir, fname);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        fs.copyFileSync(src, dest);
      }
    }

    magazines.push({
      id: r.id,
      slug,
      name: cleanMag.name || r.name,
      month: cleanMag.month || r.month,
      year: cleanMag.year || r.year,
      description: cleanMag.description || r.description || '',
      coverImage: cleanMag.coverImage || '/images/static-cover-image.jpg',
      frontCoverImage: cleanMag.frontCoverImage || '/images/robot-cover-photo.jpg',
      frontCoverFocalX: cleanMag.frontCoverFocalX ?? 50,
      frontCoverFocalY: cleanMag.frontCoverFocalY ?? 50,
      issuePageEnabled: Boolean(cleanMag.issuePageEnabled),
      issueButtonLabel: cleanMag.issueButtonLabel || 'View Issue',
      volume: cleanMag.volume || '1',
      issueNumber: cleanMag.issueNumber || '1',
      coverCaption: cleanMag.coverCaption || '',
      projectCount: chapters.length,
      version: r.version,
      contentHash: r.content_hash,
      updatedAt: r.updated_at,
    });

    details[r.id] = {
      magazine: {
        ...cleanMag,
        id: r.id,
        slug,
        status: 'Published',
        version: r.version,
        contentHash: r.content_hash,
        updatedAt: r.updated_at,
      },
      chapters,
    };
    details[slug] = details[r.id];
  }

  const snapshot = {
    exportedAt: Date.now(),
    settings,
    magazines,
    details,
  };

  const outFile = path.join(outDir, 'published.json');
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2));
  return { outFile, count: magazines.length };
}

// Run directly when invoked via CLI
if (process.argv[1] && process.argv[1].endsWith('export-static.mjs')) {
  const res = exportStaticPublishedSnapshot();
  console.log(`Exported ${res.count} published magazine(s) to ${res.outFile}`);
}
