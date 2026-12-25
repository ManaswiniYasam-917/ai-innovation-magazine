import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  GitCompare,
  GripVertical,
  Plus,
  Redo2,
  Rocket,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { adminFetch } from './api';
import { MONTHS } from '../data/magazines';
import { PublicBookReader } from '../public/PublicBookReader';
import { generateQrDataUrl, generateQrSvg } from '../utils/qr';
import { buildMagazinePublicUrl, isLocalOrPrivateHost, resolveBaseUrlForQr, slugifyMagazine } from '../utils/publicUrl';

export function MagazineManageModal({
  magazineId,
  allProjects = [],
  globalSettings = {},
  userRole = 'Admin',
  onClose,
  onEditProject,
  onRefreshAll,
}) {
  const [magazine, setMagazine] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [diff, setDiff] = useState({ unpublishedCount: 0, changes: [] });
  const [tab, setTab] = useState('chapters'); // 'chapters' | 'settings'
  const [selectedIds, setSelectedIds] = useState([]);
  const [focusedIdx, setFocusedIdx] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [moveInputs, setMoveInputs] = useState({});
  const [bulkMovePos, setBulkMovePos] = useState('1');
  const [addProjectId, setAddProjectId] = useState('');

  const [orderUndo, setOrderUndo] = useState([]);
  const [orderRedo, setOrderRedo] = useState([]);

  const [showCompare, setShowCompare] = useState(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduleInput, setScheduleInput] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewChapterId, setPreviewChapterId] = useState(null);
  const [qrSvg, setQrSvg] = useState('');
  const [qrPng, setQrPng] = useState('');
  const [toast, setToast] = useState('');

  const showMsg = (m) => {
    setToast(m);
    window.setTimeout(() => setToast(''), 2600);
  };

  const loadMagazine = useCallback(async () => {
    const data = await adminFetch(`/api/admin/magazines/${magazineId}`);
    setMagazine(data.magazine);
    setChapters(data.chapters || []);
    setDiff(data.diff || { unpublishedCount: 0, changes: [] });
    if (data.magazine?.scheduledAt) {
      const dt = new Date(data.magazine.scheduledAt);
      setScheduleInput(dt.toISOString().slice(0, 16));
    }
  }, [magazineId]);

  useEffect(() => {
    loadMagazine();
  }, [loadMagazine]);

  const resolvedBase = resolveBaseUrlForQr(globalSettings);
  const publicQrUrl = magazine
    ? buildMagazinePublicUrl(resolvedBase, magazine, {
        mode: magazine.issuePageEnabled ? 'issue' : 'read',
      })
    : '';

  useEffect(() => {
    if (!publicQrUrl) return;
    generateQrSvg(publicQrUrl, { width: 220 }).then((s) => s && setQrSvg(s));
    generateQrDataUrl(publicQrUrl, { width: 320 }).then((p) => p && setQrPng(p));
  }, [publicQrUrl]);

  const persistChapterOrder = useCallback(
    async (nextChapters, summary = 'Reordered chapters', recordUndo = true) => {
      if (recordUndo) {
        setOrderUndo((u) => [...u.slice(-19), chapters]);
        setOrderRedo([]);
      }
      setChapters(nextChapters);
      const items = nextChapters.map((c) => ({ projectId: c.id, hidden: Boolean(c.hidden) }));
      await adminFetch(`/api/admin/magazines/${magazineId}/chapters`, {
        method: 'PUT',
        body: { items, summary },
      });
      await loadMagazine();
      onRefreshAll?.();
    },
    [chapters, magazineId, loadMagazine, onRefreshAll]
  );

  const handleMoveSingle = useCallback(
    async (fromIdx, toIdx) => {
      if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= chapters.length) return;
      const next = [...chapters];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      setFocusedIdx(toIdx);
      await persistChapterOrder(
        next,
        `Moved "${moved.title}" from position ${fromIdx + 1} to ${toIdx + 1}`
      );
      showMsg(`Moved to position ${toIdx + 1} (saved to draft)`);
    },
    [chapters, persistChapterOrder]
  );

  // Alt + Up / Alt + Down keyboard shortcuts for quick reordering
  useEffect(() => {
    const onKey = (e) => {
      if (tab !== 'chapters' || previewOpen || focusedIdx === null) return;
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        if (focusedIdx > 0) handleMoveSingle(focusedIdx, focusedIdx - 1);
      } else if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        if (focusedIdx < chapters.length - 1) handleMoveSingle(focusedIdx, focusedIdx + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, previewOpen, focusedIdx, chapters.length, handleMoveSingle]);

  const handleSwapSelected = async () => {
    if (selectedIds.length !== 2) return;
    const i1 = chapters.findIndex((c) => c.id === selectedIds[0]);
    const i2 = chapters.findIndex((c) => c.id === selectedIds[1]);
    if (i1 < 0 || i2 < 0) return;
    const next = [...chapters];
    [next[i1], next[i2]] = [next[i2], next[i1]];
    await persistChapterOrder(
      next,
      `Swapped Chapter ${i1 + 1} ("${chapters[i1].title}") with Chapter ${i2 + 1} ("${chapters[i2].title}")`
    );
    showMsg(`Swapped positions ${i1 + 1} ↔ ${i2 + 1} (saved to draft)`);
  };

  const handleMoveSelectedTo = async () => {
    if (selectedIds.length === 0) return;
    const targetPos = Math.max(1, Math.min(chapters.length, Number(bulkMovePos) || 1)) - 1;
    const selectedSet = new Set(selectedIds);
    const picked = chapters.filter((c) => selectedSet.has(c.id));
    const remaining = chapters.filter((c) => !selectedSet.has(c.id));
    const insertAt = Math.min(remaining.length, targetPos);
    const next = [...remaining.slice(0, insertAt), ...picked, ...remaining.slice(insertAt)];
    await persistChapterOrder(
      next,
      `Moved ${picked.length} selected chapter(s) to position ${targetPos + 1}`
    );
    showMsg(`Moved ${picked.length} project(s) to position ${targetPos + 1}`);
  };

  const handleUndoOrder = async () => {
    if (!orderUndo.length) return;
    const prev = orderUndo[orderUndo.length - 1];
    setOrderRedo((r) => [...r, chapters]);
    setOrderUndo((u) => u.slice(0, -1));
    await persistChapterOrder(prev, 'Undid chapter order change', false);
    showMsg('Undid order change');
  };

  const handleRedoOrder = async () => {
    if (!orderRedo.length) return;
    const next = orderRedo[orderRedo.length - 1];
    setOrderUndo((u) => [...u, chapters]);
    setOrderRedo((r) => r.slice(0, -1));
    await persistChapterOrder(next, 'Redid chapter order change', false);
    showMsg('Redid order change');
  };

  const handlePublish = async () => {
    await adminFetch(`/api/admin/magazines/${magazineId}/publish`, { method: 'POST' });
    setShowPublishConfirm(false);
    await loadMagazine();
    onRefreshAll?.();
    showMsg('Published live! Public front end updated immediately.');
  };

  const handleDiscardDraft = async () => {
    await adminFetch(`/api/admin/magazines/${magazineId}/discard-draft`, { method: 'POST' });
    await loadMagazine();
    onRefreshAll?.();
    showMsg('Discarded draft changes and reverted to live version.');
  };

  if (!magazine) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center">
        <div className="bg-white rounded-2xl px-6 py-4 text-sm text-slate-600">Loading magazine...</div>
      </div>
    );
  }

  if (previewOpen) {
    return (
      <div className="fixed inset-0 z-[70]">
        <PublicBookReader
          magazine={magazine}
          chapters={chapters.filter((c) => !c.hidden)}
          settings={globalSettings}
          isPreview={true}
          initialChapterId={previewChapterId}
          onClose={() => {
            setPreviewOpen(false);
            setPreviewChapterId(null);
          }}
        />
      </div>
    );
  }

  const unassignedProjects = allProjects.filter((p) => !chapters.some((c) => c.id === p.id));

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header Bar */}
        <header className="shrink-0 px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  magazine.status === 'Published'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {magazine.status}
              </span>
              <span className="text-xs text-slate-500">
                {magazine.month} {magazine.year} · v{magazine.version}
              </span>
              {diff.unpublishedCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#F26522] text-[10px] font-bold">
                  {diff.unpublishedCount} Unpublished change{diff.unpublishedCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-[#1F2A44] mt-0.5">{magazine.name}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {diff.unpublishedCount > 0 && (
              <button
                type="button"
                onClick={() => setShowCompare((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-orange-300 bg-orange-50 text-[#F26522] text-xs font-bold"
              >
                <GitCompare className="w-3.5 h-3.5" /> Compare ({diff.unpublishedCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPreviewChapterId(null);
                setPreviewOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1F2A44] hover:bg-slate-800 text-white text-xs font-bold"
            >
              <Eye className="w-3.5 h-3.5" /> Preview Draft
            </button>
            {userRole === 'Admin' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowSchedule((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
                  title="Schedule publish date/time"
                >
                  <CalendarClock className="w-3.5 h-3.5" /> Schedule
                </button>
                <button
                  type="button"
                  onClick={() => setShowPublishConfirm(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  <Rocket className="w-3.5 h-3.5" /> Publish
                </button>
              </>
            )}
            {magazine.status === 'Published' && diff.unpublishedCount > 0 && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold"
                title="Discard draft changes and revert to live"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Discard Draft
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Compare Drawer */}
        {showCompare && (
          <div className="px-5 py-3 bg-orange-50/70 border-b border-orange-200 text-xs">
            <div className="font-bold text-[#1F2A44] mb-1">Changes Since Live Version:</div>
            <ul className="list-disc pl-5 space-y-0.5 text-slate-700">
              {(diff.changes || []).map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Schedule Bar */}
        {showSchedule && userRole === 'Admin' && (
          <div className="px-5 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-700">Schedule Publish:</span>
            <input
              type="datetime-local"
              value={scheduleInput}
              onChange={(e) => setScheduleInput(e.target.value)}
              className="px-2.5 py-1 rounded border border-slate-300 bg-white"
            />
            <button
              type="button"
              onClick={async () => {
                await adminFetch(`/api/admin/magazines/${magazineId}/schedule`, {
                  method: 'POST',
                  body: { scheduledAt: scheduleInput || null },
                });
                setShowSchedule(false);
                await loadMagazine();
                showMsg(scheduleInput ? 'Scheduled publish saved!' : 'Schedule cleared.');
              }}
              className="px-3 py-1 rounded bg-[#F26522] text-white font-bold"
            >
              Save Schedule
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="px-5 pt-2 border-b border-slate-200 flex items-center gap-4 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('chapters')}
            className={`pb-2 border-b-2 ${
              tab === 'chapters' ? 'border-[#F26522] text-[#F26522]' : 'border-transparent text-slate-500'
            }`}
          >
            Chapters ({chapters.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`pb-2 border-b-2 ${
              tab === 'settings' ? 'border-[#F26522] text-[#F26522]' : 'border-transparent text-slate-500'
            }`}
          >
            Issue Settings
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'chapters' ? (
            <div className="space-y-3">
              {/* Reorder / Swap Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedIds.length !== 2}
                    onClick={handleSwapSelected}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F26522] text-white font-bold disabled:opacity-40"
                    title="Select exactly 2 chapters to swap their positions"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Swap Selected (2)
                  </button>
                  {selectedIds.length >= 1 && (
                    <div className="inline-flex items-center gap-1">
                      <span className="text-slate-600 font-semibold">Move {selectedIds.length} to pos:</span>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, chapters.length)}
                        value={bulkMovePos}
                        onChange={(e) => setBulkMovePos(e.target.value)}
                        className="w-14 px-2 py-1 rounded border border-slate-300 text-center"
                      />
                      <button
                        type="button"
                        onClick={handleMoveSelectedTo}
                        className="px-2.5 py-1 rounded bg-slate-800 text-white font-bold"
                      >
                        Go
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!orderUndo.length}
                    onClick={handleUndoOrder}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Undo
                  </button>
                  <button
                    type="button"
                    disabled={!orderRedo.length}
                    onClick={handleRedoOrder}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
                  >
                    <Redo2 className="w-3.5 h-3.5" /> Redo
                  </button>
                </div>

                {unassignedProjects.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={addProjectId}
                      onChange={(e) => setAddProjectId(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white max-w-[200px]"
                    >
                      <option value="">Add existing project...</option>
                      {unassignedProjects.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addProjectId}
                      onClick={async () => {
                        const proj = unassignedProjects.find((p) => p.id === addProjectId);
                        if (!proj) return;
                        await persistChapterOrder([...chapters, proj], `Added chapter: "${proj.title}"`);
                        setAddProjectId('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white font-bold disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                )}
              </div>

              <div className="text-[11px] text-slate-400">
                Tip: Drag rows to reorder, type a target position number, select 2 rows to Swap, or click a row and press <kbd className="px-1 py-0.5 bg-slate-100 rounded border">Alt+↑</kbd> / <kbd className="px-1 py-0.5 bg-slate-100 rounded border">Alt+↓</kbd>.
              </div>

              {chapters.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400 border border-dashed border-slate-300 rounded-xl">
                  No chapters in this magazine yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {chapters.map((ch, idx) => {
                    const isSel = selectedIds.includes(ch.id);
                    const isFocus = focusedIdx === idx;
                    return (
                      <div
                        key={ch.id}
                        draggable
                        onClick={() => setFocusedIdx(idx)}
                        onDragStart={() => setDragIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIdx !== null && dragIdx !== idx) handleMoveSingle(dragIdx, idx);
                          setDragIdx(null);
                        }}
                        className={`rounded-xl border p-3 flex flex-wrap items-center gap-3 transition-colors ${
                          isFocus ? 'border-[#F26522] bg-orange-50/40' : 'border-slate-200 bg-white'
                        } ${ch.hidden ? 'opacity-55' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={(e) => {
                            e.stopPropagation();
                            setSelectedIds((prev) =>
                              prev.includes(ch.id) ? prev.filter((x) => x !== ch.id) : [...prev, ch.id]
                            );
                          }}
                          className="accent-[#F26522] w-4 h-4"
                        />
                        <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                        <span className="px-2 py-0.5 rounded bg-[#1F2A44] text-white text-[11px] font-bold tabular-nums">
                          Ch {idx + 1}
                        </span>
                        <div className="flex-1 min-w-[180px]">
                          <div className="font-bold text-sm text-slate-900 truncate">{ch.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {ch.department} · {ch.author || 'No author'} · v{ch.version}
                          </div>
                        </div>

                        {/* Move to position input */}
                        <div className="flex items-center gap-1 text-xs">
                          <span className="text-[10px] text-slate-400">Pos:</span>
                          <input
                            type="number"
                            min={1}
                            max={chapters.length}
                            value={moveInputs[ch.id] ?? idx + 1}
                            onChange={(e) => setMoveInputs({ ...moveInputs, [ch.id]: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                const target = Math.max(1, Math.min(chapters.length, Number(moveInputs[ch.id] || idx + 1))) - 1;
                                handleMoveSingle(idx, target);
                              }
                            }}
                            className="w-12 px-1.5 py-1 rounded border border-slate-300 text-center text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const target = Math.max(1, Math.min(chapters.length, Number(moveInputs[ch.id] || idx + 1))) - 1;
                              handleMoveSingle(idx, target);
                            }}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-bold"
                          >
                            Move
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSingle(idx, idx - 1)}
                            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx >= chapters.length - 1}
                            onClick={() => handleMoveSingle(idx, idx + 1)}
                            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewChapterId(ch.id);
                              setPreviewOpen(true);
                            }}
                            className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold"
                            title="Preview this chapter in book"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditProject?.(ch.id, magazine.id)}
                            className="px-2.5 py-1 rounded bg-[#1F2A44] text-white text-[11px] font-bold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = chapters.map((x, i) => (i === idx ? { ...x, hidden: !x.hidden } : x));
                              persistChapterOrder(next, `${ch.hidden ? 'Shown' : 'Hidden'} chapter "${ch.title}"`);
                            }}
                            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100"
                            title={ch.hidden ? 'Show chapter' : 'Hide chapter'}
                          >
                            {ch.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = chapters.filter((_, i) => i !== idx);
                              persistChapterOrder(next, `Removed chapter "${ch.title}" from magazine`);
                            }}
                            className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="Remove from magazine"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-xl space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Magazine Name</label>
                <input
                  type="text"
                  value={magazine.name || ''}
                  onChange={(e) => setMagazine({ ...magazine, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Month</label>
                  <select
                    value={magazine.month || 'January'}
                    onChange={(e) => setMagazine({ ...magazine, month: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Year</label>
                  <input
                    type="number"
                    value={magazine.year || 2027}
                    onChange={(e) => setMagazine({ ...magazine, year: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Public URL Slug (e.g. ai-innovation-jan-2027)</label>
                <input
                  type="text"
                  value={magazine.slug || ''}
                  onChange={(e) => setMagazine({ ...magazine, slug: e.target.value })}
                  placeholder={slugifyMagazine(magazine)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              {/* QR Code & Public Share Link */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <div className="font-bold text-slate-900">QR Code &amp; Public Share Link</div>
                {(!resolvedBase || isLocalOrPrivateHost(resolvedBase)) && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-800">
                    <strong>Notice:</strong>{' '}
                    {resolvedBase
                      ? `Using LAN address (${resolvedBase}) — works on the same Wi-Fi. Set Public Website Address in Templates & Settings for external phones.`
                      : 'QR links need a public URL. Set Public Website Address in Templates & Settings.'}
                  </div>
                )}
                <div className="flex items-center gap-4">
                  {qrSvg && (
                    <div
                      className="w-28 h-28 shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 [&>svg]:w-full [&>svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="text-[11px] font-mono bg-white border border-slate-200 rounded px-2.5 py-1.5 break-all text-slate-700">
                      {publicQrUrl}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(publicQrUrl);
                          showMsg('Public link copied!');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1F2A44] text-white font-bold text-[11px]"
                      >
                        <Copy className="w-3 h-3" /> Copy link
                      </button>
                      {qrSvg && (
                        <a
                          href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                          download={`${slugifyMagazine(magazine)}-qr.svg`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold text-[11px]"
                        >
                          <Download className="w-3 h-3" /> Download SVG
                        </a>
                      )}
                      {qrPng && (
                        <a
                          href={qrPng}
                          download={`${slugifyMagazine(magazine)}-qr.png`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold text-[11px]"
                        >
                          <Download className="w-3 h-3" /> Download PNG
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Editor&apos;s Note</label>
                <textarea
                  rows={4}
                  value={magazine.editorNote || ''}
                  onChange={(e) => setMagazine({ ...magazine, editorNote: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              {/* Scientific Journal "Issue Page" Settings (Additive, view-only toggle) */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <div>
                    <div className="font-bold text-slate-900">Enable Scientific Journal &quot;Issue Page&quot;</div>
                    <div className="text-[11px] text-slate-500">
                      When ON, readers can view this issue as a structured Current Issue page before opening the book.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(magazine.issuePageEnabled)}
                    onChange={(e) => setMagazine({ ...magazine, issuePageEnabled: e.target.checked })}
                    className="accent-[#F26522] w-4 h-4"
                  />
                </label>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold mb-1">Volume</label>
                    <input
                      type="text"
                      value={magazine.volume ?? '1'}
                      onChange={(e) => setMagazine({ ...magazine, volume: e.target.value })}
                      placeholder="1"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Issue Number</label>
                    <input
                      type="text"
                      value={magazine.issueNumber ?? '1'}
                      onChange={(e) => setMagazine({ ...magazine, issueNumber: e.target.value })}
                      placeholder="1"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Issue Button Label</label>
                    <select
                      value={magazine.issueButtonLabel || 'View Issue'}
                      onChange={(e) => setMagazine({ ...magazine, issueButtonLabel: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                    >
                      <option value="View Issue">View Issue</option>
                      <option value="Table of Contents">Table of Contents</option>
                      <option value="Read Issue">Read Issue</option>
                      <option value="Current Issue">Current Issue</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold mb-1">Cover Story Caption</label>
                  <textarea
                    rows={2}
                    value={magazine.coverCaption || ''}
                    onChange={(e) => setMagazine({ ...magazine, coverCaption: e.target.value })}
                    placeholder="Describe what the cover image shows..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">Featured Project</label>
                    <select
                      value={magazine.featuredProjectId || ''}
                      onChange={(e) => setMagazine({ ...magazine, featuredProjectId: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                    >
                      <option value="">None</option>
                      {chapters.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={magazine.groupProjectsByDept !== false}
                      onChange={(e) => setMagazine({ ...magazine, groupProjectsByDept: e.target.checked })}
                      className="accent-[#F26522]"
                    />
                    <span className="font-semibold">Group projects by department</span>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={magazine.ctaTitle || ''}
                    onChange={(e) => setMagazine({ ...magazine, ctaTitle: e.target.value })}
                    placeholder="CTA Title (optional)"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="text"
                    value={magazine.ctaText || ''}
                    onChange={(e) => setMagazine({ ...magazine, ctaText: e.target.value })}
                    placeholder="CTA description"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="text"
                    value={magazine.ctaLink || ''}
                    onChange={(e) => setMagazine({ ...magazine, ctaLink: e.target.value })}
                    placeholder="CTA URL (https://...)"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {/* Science Print Style Inside Page Layout */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="font-bold text-slate-900">Inside Page Layout Style</div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Layout Style</label>
                    <select
                      value={magazine.layoutStyle || 'classic'}
                      onChange={(e) => setMagazine({ ...magazine, layoutStyle: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                    >
                      <option value="classic">Classic (current)</option>
                      <option value="science_print">Science print style</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Columns</label>
                    <select
                      value={magazine.scienceColumns || 2}
                      onChange={(e) => setMagazine({ ...magazine, scienceColumns: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                    >
                      <option value={1}>1 Column</option>
                      <option value={2}>2 Columns (default)</option>
                      <option value={3}>3 Columns</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Body Font Size (pt)</label>
                    <select
                      value={magazine.scienceFontSize || 10.5}
                      onChange={(e) => setMagazine({ ...magazine, scienceFontSize: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                    >
                      <option value={10}>10 pt</option>
                      <option value={10.5}>10.5 pt (default)</option>
                      <option value={11}>11 pt</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['showSideRail', 'Show outer side rail', false],
                    ['showColumnHairline', 'Column hairline divider', true],
                    ['showDropCaps', 'Drop cap on opening paragraph', true],
                    ['showPullQuotes', 'Show pull-quotes', true],
                  ].map(([key, label, def]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={magazine[key] !== undefined ? Boolean(magazine[key]) : def}
                        onChange={(e) => setMagazine({ ...magazine, [key]: e.target.checked })}
                        className="accent-[#F26522]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await adminFetch(`/api/admin/magazines/${magazine.id}`, {
                    method: 'PUT',
                    body: magazine,
                  });
                  await loadMagazine();
                  onRefreshAll?.();
                  showMsg('Saved to draft (preview before publishing).');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F26522] text-white font-bold"
              >
                <Save className="w-3.5 h-3.5" /> Save Draft Settings
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Publish Confirmation Modal */}
      {showPublishConfirm && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-emerald-600 font-bold text-base">
              <CheckCircle2 className="w-5 h-5" /> Publish to Public Reader
            </div>
            <p className="text-xs text-slate-600">
              Publishing will copy your draft version of <strong>{magazine.name}</strong> to the live front end immediately.
            </p>
            {diff.changes?.length > 0 && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs max-h-40 overflow-y-auto">
                <div className="font-bold text-slate-700 mb-1">Changes going live:</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                  {diff.changes.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPublishConfirm(false)}
                className="px-3 py-1.5 rounded-lg border text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePublish}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                Confirm & Publish Live
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-[80] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
