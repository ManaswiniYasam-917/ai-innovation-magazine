import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BUILT_IN_PROJECTS } from './data/projects';
import { OpeningSpread } from './components/OpeningSpread';
import { IssueFlipbookReader } from './components/IssueFlipbookReader';
import { FlipbookReader } from './components/FlipbookReader';
import { ImportChaptersModal } from './components/ImportChaptersModal';
import { IssueSettingsModal } from './components/IssueSettingsModal';
import {
  deleteChapter,
  deleteMagazineAndChapters,
  loadCustomLogo,
  loadMagazinesAndChapters,
  saveChapter,
  saveChaptersBulk,
  saveCustomLogo,
  saveMagazine,
} from './utils/storage';
import { fileToDataUrl, parseProjectDocument } from './utils/docParser';
import { enhanceImageAsset } from './utils/imageEnhancer';
import { invalidateChapterCache } from './utils/issuePaginator';
import { formatIssueLabel } from './data/magazines';

export function App() {
  const [magazines, setMagazines] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [customLogoSrc, setCustomLogoSrc] = useState(null);

  const [selectedMagazineId, setSelectedMagazineId] = useState(null);
  const [activeMagazineId, setActiveMagazineId] = useState(null);
  const [activeInitialChapterId, setActiveInitialChapterId] = useState(null);
  const [activeTemplate, setActiveTemplate] = useState(null);

  const [importModalMagId, setImportModalMagId] = useState(null);
  const [newIssueModalOpen, setNewIssueModalOpen] = useState(false);
  const [renameIssueTarget, setRenameIssueTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message) => {
    setToast(message);
    window.clearTimeout(window.__aiInnovToast);
    window.__aiInnovToast = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([loadMagazinesAndChapters(), loadCustomLogo()]).then(
      ([{ magazines: loadedMags, chapters: loadedChapters }, logo]) => {
        if (!mounted) return;
        setMagazines(loadedMags);
        setChapters(loadedChapters);
        setCustomLogoSrc(logo);
        const firstId = loadedMags[0]?.id || null;
        setSelectedMagazineId(firstId);

        // Honor deep link `?issue=...&chapter=...`
        try {
          const params = new URLSearchParams(window.location.search);
          const qIssue = params.get('issue');
          const qChapter = params.get('chapter');
          if (qIssue && loadedMags.some((m) => m.id === qIssue)) {
            setSelectedMagazineId(qIssue);
            setActiveMagazineId(qIssue);
            setActiveInitialChapterId(qChapter || null);
          }
        } catch {
          // ignore invalid URL params
        }
      }
    );
    return () => {
      mounted = false;
    };
  }, []);

  const templateProject = BUILT_IN_PROJECTS[0] || null;

  const activeMagazine = useMemo(
    () => magazines.find((m) => m.id === activeMagazineId) || null,
    [magazines, activeMagazineId]
  );

  const activeChapters = useMemo(
    () => chapters.filter((c) => c.magazineId === activeMagazineId),
    [chapters, activeMagazineId]
  );

  const handleOpenMagazine = (mag, chapterId = null) => {
    // Request real browser fullscreen immediately inside the user click gesture (if setting ON)
    try {
      const saved = JSON.parse(localStorage.getItem('magazine_reader_settings_v1') || '{}');
      const wantsFs = saved.openInFullscreen !== false;
      if (wantsFs && !document.fullscreenElement && !document.webkitFullscreenElement) {
        const el = document.documentElement;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(el)).catch(() => {
            showToast('Press F11 for full screen');
          });
        }
      }
    } catch {
      // non-fatal
    }
    setSelectedMagazineId(mag.id);
    setActiveMagazineId(mag.id);
    setActiveInitialChapterId(chapterId);
  };

  const handleCloseReader = () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch {
      // ignore
    }
    setActiveMagazineId(null);
    setActiveInitialChapterId(null);
  };

  const handleSaveMagazine = async (mag) => {
    const saved = await saveMagazine(mag);
    setMagazines((prev) => {
      const exists = prev.some((m) => m.id === saved.id);
      return exists ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev];
    });
    setSelectedMagazineId(saved.id);
    setNewIssueModalOpen(false);
    setRenameIssueTarget(null);
    showToast(`Saved "${saved.name} — ${formatIssueLabel(saved)}"`);
  };

  const handleDeleteIssue = async (mag) => {
    if (magazines.length <= 1) {
      showToast('Keep at least one magazine issue.');
      return;
    }
    const chCount = chapters.filter((c) => c.magazineId === mag.id).length;
    if (!window.confirm(`Delete "${mag.name} — ${formatIssueLabel(mag)}" and its ${chCount} chapter(s)?`)) {
      return;
    }
    await deleteMagazineAndChapters(mag.id);
    setMagazines((prev) => prev.filter((m) => m.id !== mag.id));
    setChapters((prev) => prev.filter((c) => c.magazineId !== mag.id));
    if (activeMagazineId === mag.id) setActiveMagazineId(null);
    if (selectedMagazineId === mag.id) {
      setSelectedMagazineId(magazines.find((m) => m.id !== mag.id)?.id || null);
    }
    showToast(`Deleted "${mag.name}"`);
  };

  const handleImportChapters = async (targetMagId, newItems) => {
    const existing = chapters.filter((c) => c.magazineId === targetMagId);
    const startOrder = existing.length + 1;
    const prepared = newItems.map((item, idx) => ({
      ...item,
      magazineId: targetMagId,
      order: startOrder + idx,
      updatedAt: Date.now(),
    }));
    await saveChaptersBulk(prepared);
    setChapters((prev) => [...prev, ...prepared]);

    const targetMag = magazines.find((m) => m.id === targetMagId);
    if (targetMag) {
      const bumped = await saveMagazine({ ...targetMag, updatedAt: Date.now() });
      setMagazines((prev) => prev.map((m) => (m.id === bumped.id ? bumped : m)));
    }

    setImportModalMagId(null);
    setSelectedMagazineId(targetMagId);
    invalidateChapterCache();
    showToast(`Added ${prepared.length} chapter${prepared.length === 1 ? '' : 's'} to issue`);
  };

  const handleReorderChapters = async (magId, reordered) => {
    await saveChaptersBulk(reordered);
    setChapters((prev) => {
      const others = prev.filter((c) => c.magazineId !== magId);
      return [...others, ...reordered];
    });
    const mag = magazines.find((m) => m.id === magId);
    if (mag) {
      const bumped = await saveMagazine({ ...mag, updatedAt: Date.now() });
      setMagazines((prev) => prev.map((m) => (m.id === bumped.id ? bumped : m)));
    }
    showToast('Chapters reordered — contents & page numbers updated');
  };

  const handleUpdateChapter = async (ch) => {
    const saved = await saveChapter(ch);
    setChapters((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
    showToast(`Updated "${saved.title}"`);
  };

  const handleToggleChapterHidden = async (ch) => {
    const updated = await saveChapter({ ...ch, hidden: !ch.hidden, updatedAt: Date.now() });
    setChapters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    showToast(updated.hidden ? `Hidden "${ch.title}"` : `Restored "${ch.title}"`);
  };

  const handleDeleteChapter = async (ch) => {
    if (!window.confirm(`Delete chapter "${ch.title}"?`)) return;
    await deleteChapter(ch.id);
    const remaining = chapters
      .filter((c) => c.magazineId === ch.magazineId && c.id !== ch.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((c, idx) => ({ ...c, order: idx + 1 }));
    await saveChaptersBulk(remaining);
    setChapters((prev) => [
      ...prev.filter((c) => c.magazineId !== ch.magazineId),
      ...remaining,
    ]);
    showToast(`Deleted "${ch.title}"`);
  };

  const handleReplaceChapterDoc = async (chapterId, file) => {
    const target = chapters.find((c) => c.id === chapterId);
    if (!target) return;
    try {
      showToast(`Replacing "${target.title}"…`);
      const parsed = await parseProjectDocument(file);
      const rawImgs = parsed.extractedImages || [];
      const enhancedAll = [];
      for (let i = 0; i < rawImgs.length; i++) {
        const res = await enhanceImageAsset(rawImgs[i], { sharpness: 'normal' });
        enhancedAll.push(res.dataUrl);
      }
      const updated = {
        ...target,
        ...parsed,
        id: target.id,
        magazineId: target.magazineId,
        order: target.order,
        coverLogo: enhancedAll[0] || target.coverLogo,
        thumbnail: enhancedAll[0] || target.thumbnail,
        architectureImage: enhancedAll[1] || '',
        resultImages: enhancedAll.slice(2, 8),
        updatedAt: Date.now(),
      };
      invalidateChapterCache(chapterId);
      await saveChapter(updated);
      setChapters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      showToast(`Replaced document for "${updated.title}"`);
    } catch (err) {
      showToast(`Replace failed: ${err?.message || 'Error'}`);
    }
  };

  const handleUploadLogo = async (file) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      await saveCustomLogo(dataUrl);
      setCustomLogoSrc(dataUrl);
      showToast('Official college logo updated!');
    } catch {
      showToast('Could not read logo image.');
    }
  };

  return (
    <>
      <OpeningSpread
        magazines={magazines}
        chapters={chapters}
        templateProject={templateProject}
        customLogoSrc={customLogoSrc}
        selectedMagazineId={selectedMagazineId}
        onSelectMagazine={setSelectedMagazineId}
        onOpenMagazine={(m) => handleOpenMagazine(m, null)}
        onOpenChapter={(m, chId) => handleOpenMagazine(m, chId)}
        onOpenTemplate={setActiveTemplate}
        onNewIssue={() => setNewIssueModalOpen(true)}
        onRenameIssue={setRenameIssueTarget}
        onDeleteIssue={handleDeleteIssue}
        onAddProjectToIssue={(magId) => setImportModalMagId(magId || magazines[0]?.id)}
        onUploadLogo={handleUploadLogo}
      />

      {activeMagazine && (
        <IssueFlipbookReader
          magazine={activeMagazine}
          chapters={activeChapters}
          initialChapterId={activeInitialChapterId}
          customLogoSrc={customLogoSrc}
          onClose={handleCloseReader}
          onSaveMagazine={handleSaveMagazine}
          onReorderChapters={handleReorderChapters}
          onUpdateChapter={handleUpdateChapter}
          onReplaceChapterDoc={handleReplaceChapterDoc}
          onToggleChapterHidden={handleToggleChapterHidden}
          onDeleteChapter={handleDeleteChapter}
          onOpenImportModal={(magId) => setImportModalMagId(magId)}
        />
      )}

      {activeTemplate && (
        <FlipbookReader
          project={activeTemplate}
          customLogoSrc={customLogoSrc}
          onClose={() => setActiveTemplate(null)}
        />
      )}

      {importModalMagId && (
        <ImportChaptersModal
          magazines={magazines}
          defaultMagazineId={importModalMagId}
          existingChaptersCount={chapters.filter((c) => c.magazineId === importModalMagId).length}
          onClose={() => setImportModalMagId(null)}
          onImportChapters={handleImportChapters}
        />
      )}

      {newIssueModalOpen && (
        <IssueSettingsModal
          mode="create"
          onClose={() => setNewIssueModalOpen(false)}
          onSave={handleSaveMagazine}
        />
      )}

      {renameIssueTarget && (
        <IssueSettingsModal
          mode="edit"
          initialMagazine={renameIssueTarget}
          onClose={() => setRenameIssueTarget(null)}
          onSave={handleSaveMagazine}
        />
      )}

      {toast && (
        <div
          className="fixed bottom-5 right-5 z-[99] px-4 py-2.5 rounded-xl text-white text-xs font-medium shadow-xl backdrop-blur-sm"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          {toast}
        </div>
      )}
    </>
  );
}

export default App;
