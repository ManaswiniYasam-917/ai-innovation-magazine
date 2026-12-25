import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { adminFetch } from './api';
import { DEPARTMENTS } from '../data/magazines';
import { PublicBlockRenderer } from '../public/PublicBlockRenderer';
import { PublicBookReader } from '../public/PublicBookReader';

const PUBLIC_READER_URL = 'http://localhost:5173';

export function ProjectEditor({ projectId, userRole = 'Admin', globalSettings = {}, onBack }) {
  const [project, setProject] = useState(null);
  const [originalSnapshot, setOriginalSnapshot] = useState(null);
  const [versions, setVersions] = useState([]);
  const [magazines, setMagazines] = useState([]);
  const [selectedSectionId, setSelectedSectionId] = useState(null);

  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'unsaved' | 'saving' | 'error'
  const [savedLabel, setSavedLabel] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [bookPreviewData, setBookPreviewData] = useState(null); // { magazine, chapters }
  const [dragSecIdx, setDragSecIdx] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [conflict, setConflict] = useState(null); // { serverVersion, serverProject }
  const [toast, setToast] = useState('');

  const showMsg = (m) => {
    setToast(m);
    window.setTimeout(() => setToast(''), 2600);
  };

  const loadProject = useCallback(async () => {
    const data = await adminFetch(`/api/admin/projects/${projectId}`);
    const p = data.project;
    if (!p.sections || p.sections.length === 0) {
      p.sections = [{ id: 'sec-1', title: 'Overview', sectionKey: 'custom', visible: true, blocks: p.blocks || [] }];
    }
    setProject(p);
    setOriginalSnapshot(JSON.stringify(p));
    setVersions(data.versions || []);
    setMagazines(data.magazines || []);
    setSelectedSectionId((prev) => prev || p.sections[0]?.id || null);
    setSaveState('saved');
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (saveState === 'unsaved') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveState]);

  const mutateProject = (updater) => {
    setProject((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setSaveState('unsaved');
      return next;
    });
  };

  const handleSave = useCallback(
    async (mode = 'live', forceOverwrite = false) => {
      if (!project) return;
      setSaveState('saving');
      try {
        const body = {
          ...project,
          saveMode: mode === 'draft_only' ? 'draft_only' : 'live',
          saveSummary: mode === 'draft_only' ? 'Saved draft only' : 'Saved & pushed live',
          expectedVersion: forceOverwrite ? undefined : project.version,
        };
        const res = await adminFetch(`/api/admin/projects/${project.id}`, {
          method: 'PUT',
          body,
        });
        setProject(res.project);
        setOriginalSnapshot(JSON.stringify(res.project));
        setSaveState('saved');
        const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setSavedLabel(`Saved · Draft (${t})`);
        showMsg('Saved to draft (preview in book, then Publish to go live).');
        setConflict(null);
        // Refresh version history
        const fresh = await adminFetch(`/api/admin/projects/${project.id}`);
        setVersions(fresh.versions || []);
      } catch (err) {
        if (err.status === 409 && err.data?.serverProject) {
          setConflict({ serverVersion: err.data.serverVersion, serverProject: err.data.serverProject });
          setSaveState('unsaved');
        } else {
          setSaveState('error');
          showMsg(err.message || 'Save failed');
        }
      }
    },
    [project]
  );

  // Ctrl+S shortcut
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave('live');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSave]);

  if (!project) {
    return <div className="p-10 text-center text-slate-500 text-sm">Loading project editor...</div>;
  }

  const sections = project.sections || [];
  const activeSec = sections.find((s) => s.id === selectedSectionId) || sections[0];

  const updateSection = (secId, fn) => {
    mutateProject((p) => ({
      ...p,
      sections: p.sections.map((s) => (s.id === secId ? fn(s) : s)),
    }));
  };

  const addSection = () => {
    const newId = `sec-${Date.now()}`;
    mutateProject((p) => ({
      ...p,
      sections: [...p.sections, { id: newId, title: 'New Section', sectionKey: 'custom', visible: true, blocks: [] }],
    }));
    setSelectedSectionId(newId);
  };

  const moveSection = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    mutateProject((p) => {
      const next = [...p.sections];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...p, sections: next };
    });
  };

  const duplicateSection = (sec) => {
    const copy = {
      ...sec,
      id: `sec-${Date.now()}`,
      title: `${sec.title} (Copy)`,
      blocks: (sec.blocks || []).map((b, i) => ({ ...b, id: `blk-${Date.now()}-${i}` })),
    };
    mutateProject((p) => ({ ...p, sections: [...p.sections, copy] }));
  };

  const deleteSection = (secId) => {
    if (sections.length <= 1) return;
    mutateProject((p) => ({ ...p, sections: p.sections.filter((s) => s.id !== secId) }));
    if (selectedSectionId === secId) {
      setSelectedSectionId(sections.find((s) => s.id !== secId)?.id || null);
    }
  };

  const addBlockToActive = (type) => {
    if (!activeSec) return;
    const base = { id: `blk-${Date.now()}`, type };
    if (type === 'paragraph') base.text = 'Write your paragraph here...';
    if (type === 'subheading') base.text = 'New Sub-heading';
    if (type === 'label') {
      base.text = 'LABEL';
      base.align = 'center';
    }
    if (type === 'arrow') {
      base.direction = 'down';
      base.symbol = '↓';
    }
    if (type === 'listItem') {
      base.text = 'List item';
      base.ordered = false;
    }
    if (type === 'pullQuote') base.text = 'Highlighted quote from the project.';
    if (type === 'figure') {
      base.src = '/images/template-preview-thumb.jpg';
      base.caption = 'Figure caption';
      base.widthPct = 100;
    }
    if (type === 'table') {
      base.headers = ['Column 1', 'Column 2', 'Column 3'];
      base.rows = [['Row 1', 'Value', 'Value']];
    }
    updateSection(activeSec.id, (s) => ({ ...s, blocks: [...(s.blocks || []), base] }));
  };

  const handleUploadImageForBlock = async (blockIdx, file, stepIdx = null) => {
    if (!file || !activeSec) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await adminFetch('/api/admin/media/upload', { method: 'POST', body: fd });
      updateSection(activeSec.id, (s) => ({
        ...s,
        blocks: s.blocks.map((b, i) => {
          if (i !== blockIdx) return b;
          if (stepIdx !== null && b.type === 'flowFigure') {
            return {
              ...b,
              steps: b.steps.map((st, si) => (si === stepIdx ? { ...st, src: res.url } : st)),
            };
          }
          return { ...b, src: res.url };
        }),
      }));
      showMsg('Image replaced — click Save to push live.');
    } catch (err) {
      showMsg(err.message || 'Image upload failed');
    }
  };

  const handleRestoreVersion = async (verId) => {
    const res = await adminFetch(`/api/admin/projects/${project.id}/restore-version/${verId}`, { method: 'POST' });
    setProject(res.project);
    setOriginalSnapshot(JSON.stringify(res.project));
    setShowHistory(false);
    setSaveState('saved');
    showMsg('Version restored and pushed live!');
  };

  const handleReimport = async () => {
    try {
      const res = await adminFetch(`/api/admin/projects/${project.id}/reimport`, { method: 'POST' });
      setProject(res.project);
      setOriginalSnapshot(JSON.stringify(res.project));
      showMsg(`Re-imported: ${res.report.importedCounts.images} images, ${res.report.importedCounts.arrows} arrows`);
    } catch (err) {
      showMsg(err.message || 'Re-import failed');
    }
  };

  const handleOpenBookPreview = async () => {
    const targetMagId = magazines[0]?.id;
    if (targetMagId) {
      const data = await adminFetch(`/api/admin/magazines/${targetMagId}`);
      // Overlay any unsaved local edits of this project into the preview chapters
      const mergedChapters = (data.chapters || [])
        .filter((c) => !c.hidden)
        .map((c) => (c.id === project.id ? { ...c, ...project } : c));
      setBookPreviewData({ magazine: data.magazine, chapters: mergedChapters });
    } else {
      setBookPreviewData({
        magazine: { id: 'preview-standalone', name: project.title, month: 'Draft', year: 2027 },
        chapters: [project],
      });
    }
  };

  const handlePublishMagazine = async () => {
    if (!magazines[0]?.id) return;
    if (saveState === 'unsaved') {
      await handleSave('draft_only');
    }
    await adminFetch(`/api/admin/magazines/${magazines[0].id}/publish`, { method: 'POST' });
    showMsg('Published! Front-end book updated live.');
  };

  return (
    <div className="flex flex-col h-screen bg-slate-100">
      {bookPreviewData && (
        <div className="fixed inset-0 z-[75]">
          <PublicBookReader
            magazine={bookPreviewData.magazine}
            chapters={bookPreviewData.chapters}
            settings={globalSettings}
            isPreview={true}
            initialChapterId={project.id}
            onClose={() => setBookPreviewData(null)}
          />
        </div>
      )}
      {/* Top Bar with Save States */}
      <header className="shrink-0 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <div className="min-w-0">
            <div className="font-bold text-sm text-slate-900 truncate">{project.title}</div>
            <div className="text-[11px] flex items-center gap-1.5">
              {saveState === 'unsaved' && (
                <span className="text-amber-600 font-semibold">● Unsaved changes</span>
              )}
              {saveState === 'saving' && (
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> Saving...
                </span>
              )}
              {saveState === 'saved' && (
                <span className="text-emerald-600 inline-flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3 h-3" /> {savedLabel || `v${project.version} Saved`}
                </span>
              )}
              {saveState === 'error' && <span className="text-rose-600 font-semibold">Save failed</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              showPreview ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {showPreview ? 'Hide Preview' : 'Page Preview'}
          </button>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <History className="w-3.5 h-3.5" /> History
          </button>
          {project.originalFilePath && (
            <button
              type="button"
              onClick={handleReimport}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              title="Re-run faithful document-order parser on stored file"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Re-import
            </button>
          )}
          <button
            type="button"
            disabled={saveState !== 'unsaved'}
            onClick={() => {
              if (originalSnapshot) {
                setProject(JSON.parse(originalSnapshot));
                setSaveState('saved');
                showMsg('Discarded unsaved changes.');
              }
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-600 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" /> Discard
          </button>
          <button
            type="button"
            onClick={() => handleSave('draft_only')}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#F26522] hover:bg-[#d85418] text-white shadow-xs"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={handleOpenBookPreview}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1F2A44] hover:bg-slate-800 text-white"
          >
            <Eye className="w-3.5 h-3.5" /> Preview Book
          </button>
          {userRole === 'Admin' && magazines[0] && (
            <button
              type="button"
              onClick={handlePublishMagazine}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Rocket className="w-3.5 h-3.5" /> Publish
            </button>
          )}
          {magazines[0] && (
            <a
              href={`${PUBLIC_READER_URL}?issue=${encodeURIComponent(magazines[0].id)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
            >
              <ExternalLink className="w-3.5 h-3.5" /> View Live
            </a>
          )}
        </div>
      </header>

      {/* 3-Column Editor Layout */}
      <div className="flex-1 min-h-0 grid grid-cols-[240px_1fr_270px] overflow-hidden">
        {/* LEFT COLUMN: Section Outline Tree */}
        <aside className="bg-white border-r border-slate-200 flex flex-col overflow-hidden">
          <div className="px-3 py-2.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Sections ({sections.length})
            </span>
            <button
              type="button"
              onClick={addSection}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F26522] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sections.map((sec, idx) => (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragSecIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragSecIdx !== null && dragSecIdx !== idx) {
                    mutateProject((p) => {
                      const next = [...p.sections];
                      const [moved] = next.splice(dragSecIdx, 1);
                      next.splice(idx, 0, moved);
                      return { ...p, sections: next };
                    });
                  }
                  setDragSecIdx(null);
                }}
                onClick={() => setSelectedSectionId(sec.id)}
                className={`group rounded-lg p-2 border cursor-pointer transition-colors ${
                  activeSec?.id === sec.id
                    ? 'border-[#F26522] bg-orange-50'
                    : 'border-transparent hover:bg-slate-50'
                } ${sec.visible === false ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-800 truncate">{sec.title}</span>
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                    <button type="button" onClick={(e) => { e.stopPropagation(); moveSection(idx, -1); }} className="p-0.5 hover:bg-slate-200 rounded"><ArrowUp className="w-3 h-3" /></button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); moveSection(idx, 1); }} className="p-0.5 hover:bg-slate-200 rounded"><ArrowDown className="w-3 h-3" /></button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); updateSection(sec.id, (s) => ({ ...s, visible: s.visible === false })); }} className="p-0.5 hover:bg-slate-200 rounded">
                      {sec.visible === false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); duplicateSection(sec); }} className="p-0.5 hover:bg-slate-200 rounded"><Copy className="w-3 h-3" /></button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); deleteSection(sec.id); }} className="p-0.5 hover:bg-rose-100 text-rose-600 rounded"><Trash2 className="w-3 h-3" /></button>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">{(sec.blocks || []).length} blocks</div>
              </div>
            ))}
          </div>
        </aside>

        {/* MAIN AREA: Selected Section Blocks (+ Optional Live Preview) */}
        <main className={`overflow-y-auto p-5 ${showPreview ? 'grid grid-cols-2 gap-5' : ''}`}>
          <div className="space-y-4">
            {activeSec && (
              <>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Section Heading
                  </label>
                  <input
                    type="text"
                    value={activeSec.title}
                    onChange={(e) => updateSection(activeSec.id, (s) => ({ ...s, title: e.target.value }))}
                    className="w-full text-lg font-bold text-slate-900 border-b border-slate-200 pb-1 outline-none focus:border-[#F26522]"
                    style={{ fontFamily: "Cambria, Georgia, serif" }}
                  />
                </div>

                {(activeSec.blocks || []).map((blk, bi) => (
                  <div key={blk.id || bi} className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {blk.type}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (bi === 0) return;
                            updateSection(activeSec.id, (s) => {
                              const arr = [...s.blocks];
                              [arr[bi - 1], arr[bi]] = [arr[bi], arr[bi - 1]];
                              return { ...s, blocks: arr };
                            });
                          }}
                          className="p-1 hover:bg-slate-100 rounded text-slate-500"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (bi >= activeSec.blocks.length - 1) return;
                            updateSection(activeSec.id, (s) => {
                              const arr = [...s.blocks];
                              [arr[bi + 1], arr[bi]] = [arr[bi], arr[bi + 1]];
                              return { ...s, blocks: arr };
                            });
                          }}
                          className="p-1 hover:bg-slate-100 rounded text-slate-500"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSection(activeSec.id, (s) => ({ ...s, blocks: s.blocks.filter((_, i) => i !== bi) }))}
                          className="p-1 hover:bg-rose-50 rounded text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {(blk.type === 'paragraph' || blk.type === 'pullQuote' || blk.type === 'listItem' || blk.type === 'subheading' || blk.type === 'label') && (
                      <textarea
                        rows={blk.type === 'paragraph' ? 4 : 2}
                        value={blk.text || ''}
                        onChange={(e) =>
                          updateSection(activeSec.id, (s) => ({
                            ...s,
                            blocks: s.blocks.map((x, i) => (i === bi ? { ...x, text: e.target.value, html: undefined } : x)),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 p-2 text-xs leading-relaxed outline-none focus:border-[#F26522]"
                      />
                    )}

                    {blk.type === 'arrow' && (
                      <select
                        value={blk.direction || 'down'}
                        onChange={(e) =>
                          updateSection(activeSec.id, (s) => ({
                            ...s,
                            blocks: s.blocks.map((x, i) => (i === bi ? { ...x, direction: e.target.value } : x)),
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      >
                        <option value="down">Down Arrow (↓)</option>
                        <option value="right">Right Arrow (→)</option>
                        <option value="up">Up Arrow (↑)</option>
                        <option value="left">Left Arrow (←)</option>
                      </select>
                    )}

                    {blk.type === 'figure' && (
                      <div className="space-y-2">
                        <img src={blk.src} alt={blk.caption || 'Figure'} className="max-h-48 mx-auto rounded border border-slate-200 object-contain bg-white" />
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer">
                            <ImagePlus className="w-3.5 h-3.5" /> Replace Image
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadImageForBlock(bi, f);
                              }}
                            />
                          </label>
                          <input
                            type="text"
                            value={blk.caption || ''}
                            placeholder="Figure caption..."
                            onChange={(e) =>
                              updateSection(activeSec.id, (s) => ({
                                ...s,
                                blocks: s.blocks.map((x, i) => (i === bi ? { ...x, caption: e.target.value } : x)),
                              }))
                            }
                            className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs"
                          />
                          <select
                            value={blk.size || 'full'}
                            onChange={(e) =>
                              updateSection(activeSec.id, (s) => ({
                                ...s,
                                blocks: s.blocks.map((x, i) => (i === bi ? { ...x, size: e.target.value } : x)),
                              }))
                            }
                            className="px-2 py-1 rounded-lg border border-slate-200 text-[11px]"
                            title="Figure width in Science print style"
                          >
                            <option value="column">Column</option>
                            <option value="full">Full Width</option>
                            <option value="plate">Plate</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {blk.type === 'flowFigure' && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <select
                            value={blk.layout || 'vertical'}
                            onChange={(e) =>
                              updateSection(activeSec.id, (s) => ({
                                ...s,
                                blocks: s.blocks.map((x, i) => (i === bi ? { ...x, layout: e.target.value } : x)),
                              }))
                            }
                            className="px-2 py-1 rounded border border-slate-200 text-xs"
                          >
                            <option value="vertical">Vertical Flow</option>
                            <option value="horizontal">Horizontal Flow</option>
                          </select>
                          <input
                            type="text"
                            value={blk.caption || ''}
                            placeholder="Flow diagram caption..."
                            onChange={(e) =>
                              updateSection(activeSec.id, (s) => ({
                                ...s,
                                blocks: s.blocks.map((x, i) => (i === bi ? { ...x, caption: e.target.value } : x)),
                              }))
                            }
                            className="flex-1 px-2.5 py-1 rounded border border-slate-200 text-xs"
                          />
                        </div>
                        <div className="pl-3 border-l-2 border-orange-200 space-y-2">
                          {(blk.steps || []).map((st, si) => (
                            <div key={st.id || si} className="flex items-center gap-2 text-xs bg-slate-50 p-2 rounded">
                              <span className="text-[10px] font-bold uppercase text-slate-500 w-14">{st.type}</span>
                              {st.type === 'label' && (
                                <input
                                  type="text"
                                  value={st.text || ''}
                                  onChange={(e) =>
                                    updateSection(activeSec.id, (s) => ({
                                      ...s,
                                      blocks: s.blocks.map((x, i) =>
                                        i === bi
                                          ? { ...x, steps: x.steps.map((ss, idx2) => (idx2 === si ? { ...ss, text: e.target.value } : ss)) }
                                          : x
                                      ),
                                    }))
                                  }
                                  className="flex-1 px-2 py-1 rounded border border-slate-200 text-xs"
                                />
                              )}
                              {st.type === 'arrow' && <span className="font-bold text-[#F26522]">{st.symbol || '↓'} Vector Arrow</span>}
                              {st.type === 'figure' && (
                                <div className="flex items-center gap-2 flex-1">
                                  <img src={st.src} alt="Flow step" className="h-12 rounded border border-slate-200 bg-white object-contain" />
                                  <label className="text-[11px] font-semibold text-[#F26522] cursor-pointer hover:underline">
                                    Replace
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleUploadImageForBlock(bi, f, si);
                                      }}
                                    />
                                  </label>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Add Block Palette */}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {[
                    ['paragraph', '+ Paragraph'],
                    ['subheading', '+ Sub-heading'],
                    ['label', '+ Label'],
                    ['arrow', '+ Arrow'],
                    ['listItem', '+ Bullet'],
                    ['figure', '+ Figure'],
                    ['pullQuote', '+ Quote'],
                    ['table', '+ Table'],
                  ].map(([t, lbl]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => addBlockToActive(t)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#F26522] text-[11px] font-semibold text-slate-700"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {showPreview && activeSec && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs h-fit sticky top-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                Live Book Preview — {activeSec.title}
              </div>
              <PublicBlockRenderer block={{ type: 'heading', title: activeSec.title }} />
              {(activeSec.blocks || []).map((blk, i) => (
                <PublicBlockRenderer key={blk.id || i} block={blk} />
              ))}
            </div>
          )}
        </main>

        {/* RIGHT COLUMN: Project Metadata */}
        <aside className="bg-white border-l border-slate-200 overflow-y-auto p-4 space-y-3 text-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Project Metadata</div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Title</label>
            <input
              type="text"
              value={project.title || ''}
              onChange={(e) => mutateProject((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Author</label>
            <input
              type="text"
              value={project.author || ''}
              onChange={(e) => mutateProject((p) => ({ ...p, author: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Roll Number</label>
            <input
              type="text"
              value={project.rollNo || ''}
              onChange={(e) => mutateProject((p) => ({ ...p, rollNo: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Department</label>
            <select
              value={project.department || 'AI & ML'}
              onChange={(e) => mutateProject((p) => ({ ...p, department: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Status</label>
            <select
              value={project.status || 'Ready'}
              onChange={(e) => mutateProject((p) => ({ ...p, status: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
            >
              <option value="Draft">Draft</option>
              <option value="Ready">Ready</option>
            </select>
          </div>

          {/* Science Print Style Fields */}
          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Editorial / Print Fields
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kicker (optional)</label>
              <input
                type="text"
                value={project.kicker || ''}
                onChange={(e) => mutateProject((p) => ({ ...p, kicker: e.target.value }))}
                placeholder="e.g. AI & ML · RESEARCH ARTICLE"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Standfirst / Summary</label>
              <textarea
                rows={2}
                value={project.summary || ''}
                onChange={(e) => mutateProject((p) => ({ ...p, summary: e.target.value }))}
                placeholder="1-2 line summary under the headline..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pull-Quote</label>
              <textarea
                rows={2}
                value={project.pullQuote || ''}
                onChange={(e) => mutateProject((p) => ({ ...p, pullQuote: e.target.value }))}
                placeholder="Key highlighted sentence..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">At a Glance (Problem / Solution / Tech / Users)</label>
              <div className="space-y-1">
                {['problem', 'solution', 'technology', 'users'].map((k) => (
                  <input
                    key={k}
                    type="text"
                    value={project.atAGlance?.[k] || ''}
                    onChange={(e) =>
                      mutateProject((p) => ({
                        ...p,
                        atAGlance: { ...(p.atAGlance || {}), [k]: e.target.value },
                      }))
                    }
                    placeholder={k.charAt(0).toUpperCase() + k.slice(1)}
                    className="w-full px-2 py-1 rounded border border-slate-200 text-[11px]"
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sidebar Box (&quot;In brief&quot;)</label>
              <input
                type="text"
                value={project.sidebarBox?.title || ''}
                onChange={(e) =>
                  mutateProject((p) => ({
                    ...p,
                    sidebarBox: { ...(p.sidebarBox || {}), title: e.target.value },
                  }))
                }
                placeholder="In brief"
                className="w-full px-2 py-1 rounded border border-slate-200 text-[11px] mb-1"
              />
              <textarea
                rows={3}
                value={(project.sidebarBox?.bullets || []).join('\n')}
                onChange={(e) =>
                  mutateProject((p) => ({
                    ...p,
                    sidebarBox: {
                      ...(p.sidebarBox || { title: 'In brief' }),
                      bullets: e.target.value.split('\n').filter(Boolean),
                    },
                  }))
                }
                placeholder="One bullet per line (3-5 bullets)..."
                className="w-full px-2 py-1 rounded border border-slate-200 text-[11px]"
              />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100">
            <div className="font-semibold text-slate-700 mb-1.5">Included in Magazines</div>
            {magazines.length === 0 ? (
              <div className="text-slate-400">Unassigned project</div>
            ) : (
              magazines.map((m) => (
                <div key={m.id} className="px-2 py-1 rounded bg-slate-50 border border-slate-200 mb-1">
                  <div className="font-bold text-slate-800">{m.name}</div>
                  <div className="text-[10px] text-slate-500">{m.month} {m.year} · {m.status}</div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Version History Modal */}
      {showHistory && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setShowHistory(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-base mb-3">Version History (Last 30)</h3>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {versions.map((v) => (
                <div key={v.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">v{v.version_num} — {v.summary}</div>
                    <div className="text-[10px] text-slate-400">
                      {v.edited_by} · {new Date(v.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreVersion(v.id)}
                    className="px-2.5 py-1 rounded bg-orange-50 text-[#F26522] font-bold hover:bg-orange-100"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Optimistic Concurrency Conflict Dialog */}
      {conflict && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-600 font-bold mb-2">
              <AlertTriangle className="w-5 h-5" /> Editing Conflict Detected
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Another admin saved version <strong>v{conflict.serverVersion}</strong> while you were editing. Choose how to proceed:
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setProject(conflict.serverProject);
                  setOriginalSnapshot(JSON.stringify(conflict.serverProject));
                  setConflict(null);
                  setSaveState('saved');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                Keep Theirs (v{conflict.serverVersion})
              </button>
              <button
                type="button"
                onClick={() => handleSave('live', true)}
                className="px-3 py-1.5 rounded-lg bg-[#F26522] text-white text-xs font-bold"
              >
                Keep Mine (Overwrite)
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
