// IndexedDB v3 storage for Magazine Issues, Chapters, custom logo, backup, and enhancement cache.
import { convertProjectToChapter, createDefaultMagazine } from '../data/magazines';
import { createDefaultLeadership } from '../data/leadership';

const DB_NAME = 'ai_innovation_flipbook_db';
const DB_VERSION = 3;
const STORE_PROJECTS = 'projects'; // kept intact as backup during migration
const STORE_MAGAZINES = 'magazines';
const STORE_CHAPTERS = 'chapters';
const STORE_META = 'meta';
const STORE_ENHANCE_CACHE = 'enhance_cache';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MAGAZINES)) {
        db.createObjectStore(STORE_MAGAZINES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
        const ch = db.createObjectStore(STORE_CHAPTERS, { keyPath: 'id' });
        ch.createIndex('magazineId', 'magazineId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_ENHANCE_CACHE)) {
        db.createObjectStore(STORE_ENHANCE_CACHE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllFromStore(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
  });
}

function putInStore(db, storeName, value, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    if (key !== undefined) tx.objectStore(storeName).put(value, key);
    else tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

function deleteFromStore(db, storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

function getMetaKey(db, key) {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(undefined);
  });
}

/**
 * One-time safe migration: wraps any existing projects into the default
 * "AI Innovation — January" magazine as chapters in order, preserving the
 * original `projects` store untouched and writing a JSON backup key in `meta`.
 */
export async function loadMagazinesAndChapters() {
  try {
    const db = await openDB();
    let magazines = await getAllFromStore(db, STORE_MAGAZINES);
    let chapters = await getAllFromStore(db, STORE_CHAPTERS);
    const migratedFlag = await getMetaKey(db, 'migrated_to_magazines_v3');

    if (!migratedFlag) {
      const legacyProjects = await getAllFromStore(db, STORE_PROJECTS);
      if (legacyProjects.length > 0) {
        // Store full backup before migrating
        await putInStore(db, STORE_META, { backedUpAt: Date.now(), projects: legacyProjects }, 'legacy_projects_backup_v3');
      }

      if (magazines.length === 0) {
        const defaultMag = createDefaultMagazine();
        await putInStore(db, STORE_MAGAZINES, defaultMag);
        magazines = [defaultMag];
      }

      const targetMag = magazines[0];
      if (legacyProjects.length > 0 && chapters.length === 0) {
        legacyProjects.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        const migrated = legacyProjects.map((p, idx) =>
          convertProjectToChapter(p, targetMag.id, idx + 1)
        );
        for (const ch of migrated) {
          await putInStore(db, STORE_CHAPTERS, ch);
        }
        chapters = migrated;
      }

      await putInStore(db, STORE_META, true, 'migrated_to_magazines_v3');
    } else if (magazines.length === 0) {
      const defaultMag = createDefaultMagazine();
      await putInStore(db, STORE_MAGAZINES, defaultMag);
      magazines = [defaultMag];
    }

    // Ensure existing issues receive updated default leadership profiles when Page 2 has no filled members yet
    magazines = magazines.map((m) => {
      const defaults = createDefaultLeadership(m.department || 'CSE-AIML');
      if (!Array.isArray(m.leadership) || m.leadership.length === 0) {
        return { ...m, leadership: defaults };
      }
      const hasAnyPage2Filled = m.leadership.some((p) => p.page === 2 && Boolean(String(p.name || '').trim()));
      if (!hasAnyPage2Filled) {
        const page1 = defaults.filter((d) => d.page === 1);
        const page2 = defaults.filter((d) => d.page === 2);
        return { ...m, leadership: [...page1, ...page2] };
      }
      return m;
    });

    chapters.sort((a, b) => (a.order || 0) - (b.order || 0));
    return { magazines, chapters };
  } catch {
    const fallbackMag = createDefaultMagazine();
    return { magazines: [fallbackMag], chapters: [] };
  }
}

export async function saveMagazine(magazine) {
  const db = await openDB();
  const updated = { ...magazine, updatedAt: Date.now() };
  await putInStore(db, STORE_MAGAZINES, updated);
  return updated;
}

export async function deleteMagazineAndChapters(magazineId) {
  const db = await openDB();
  const allChapters = await getAllFromStore(db, STORE_CHAPTERS);
  const toDelete = allChapters.filter((c) => c.magazineId === magazineId);
  for (const ch of toDelete) {
    await deleteFromStore(db, STORE_CHAPTERS, ch.id);
  }
  await deleteFromStore(db, STORE_MAGAZINES, magazineId);
  return true;
}

export async function saveChapter(chapter) {
  const db = await openDB();
  const updated = { ...chapter, updatedAt: Date.now() };
  await putInStore(db, STORE_CHAPTERS, updated);
  return updated;
}

export async function saveChaptersBulk(chapters) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CHAPTERS, 'readwrite');
    const store = tx.objectStore(STORE_CHAPTERS);
    for (const ch of chapters) store.put({ ...ch, updatedAt: Date.now() });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteChapter(chapterId) {
  const db = await openDB();
  await deleteFromStore(db, STORE_CHAPTERS, chapterId);
  return true;
}

// Legacy exports kept so nothing breaks
export async function loadUserProjects() {
  const { chapters } = await loadMagazinesAndChapters();
  return chapters;
}
export async function saveUserProject(project) {
  return saveChapter(project);
}
export async function deleteUserProject(id) {
  return deleteChapter(id);
}

export async function loadCustomLogo() {
  try {
    const db = await openDB();
    return (await getMetaKey(db, 'collegeLogo')) || null;
  } catch {
    return localStorage.getItem('rvr_nri_custom_logo_v1') || null;
  }
}

export async function saveCustomLogo(dataUrl) {
  try {
    const db = await openDB();
    if (dataUrl) await putInStore(db, STORE_META, dataUrl, 'collegeLogo');
    else await deleteFromStore(db, STORE_META, 'collegeLogo');
    return true;
  } catch {
    if (dataUrl) localStorage.setItem('rvr_nri_custom_logo_v1', dataUrl);
    else localStorage.removeItem('rvr_nri_custom_logo_v1');
    return true;
  }
}

export async function loadDefaultLeadership() {
  try {
    const db = await openDB();
    return (await getMetaKey(db, 'default_leadership_v1')) || null;
  } catch {
    return null;
  }
}

export async function saveDefaultLeadership(leadershipList) {
  try {
    const db = await openDB();
    await putInStore(db, STORE_META, leadershipList, 'default_leadership_v1');
    return true;
  } catch {
    return false;
  }
}

export async function getCachedEnhancement(cacheKey) {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_ENHANCE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_ENHANCE_CACHE).get(cacheKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putCachedEnhancement(cacheKey, value) {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_ENHANCE_CACHE, 'readwrite');
      tx.objectStore(STORE_ENHANCE_CACHE).put(value, cacheKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}
