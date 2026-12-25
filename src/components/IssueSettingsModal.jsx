import React, { useRef, useState } from 'react';
import { ImagePlus, Palette, Trash2, X } from 'lucide-react';
import {
  DEFAULT_BACK_COVER,
  DEFAULT_FRONT_COVER,
  MONTHS,
  createEmptyMagazine,
  getComingJanuaryYear,
} from '../data/magazines';
import { readAndOptimizeBackgroundImage } from '../utils/imageUpload';

const ACCENT_PRESETS = [
  { label: 'College Orange', value: '#F26522' },
  { label: 'Deep Teal', value: '#0E7C7B' },
  { label: 'Academic Navy', value: '#1F2A44' },
  { label: 'Royal Indigo', value: '#4338ca' },
];

export function IssueSettingsModal({ initialMagazine, mode = 'create', onClose, onSave }) {
  const coverInputRef = useRef(null);
  const tyInputRef = useRef(null);

  const [draft, setDraft] = useState(() => {
    if (initialMagazine) return { ...initialMagazine };
    return createEmptyMagazine({
      name: 'AI Innovation',
      month: 'February',
      year: getComingJanuaryYear(),
    });
  });
  const [error, setError] = useState('');

  const update = (k, v) => setDraft((prev) => ({ ...prev, [k]: v }));

  const handlePickCover = async (file) => {
    if (!file) return;
    try {
      const optimized = await readAndOptimizeBackgroundImage(file);
      setDraft((prev) => ({
        ...prev,
        frontCoverImage: optimized,
        frontCoverFocalX: prev.frontCoverFocalX ?? 50,
        frontCoverFocalY: prev.frontCoverFocalY ?? 50,
      }));
      setError('');
    } catch (err) {
      setError(err?.message || 'Could not load front cover image.');
    }
  };

  const handleFrontFocalDrag = (e) => {
    if (e.buttons !== 1 && e.type === 'pointermove') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
    setDraft((prev) => ({ ...prev, frontCoverFocalX: x, frontCoverFocalY: y }));
  };

  const handlePickThankYou = async (file) => {
    if (!file) return;
    try {
      const optimized = await readAndOptimizeBackgroundImage(file);
      setDraft((prev) => ({
        ...prev,
        backCoverImage: optimized,
        thankYouImage: optimized,
        backCoverFocalX: prev.backCoverFocalX ?? 50,
        backCoverFocalY: prev.backCoverFocalY ?? 45,
      }));
      setError('');
    } catch (err) {
      setError(err?.message || 'Could not load back cover image.');
    }
  };

  const handleFocalDrag = (e) => {
    if (e.buttons !== 1 && e.type === 'pointermove') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
    setDraft((prev) => ({
      ...prev,
      backCoverFocalX: x,
      backCoverFocalY: y,
      thankYouFocalX: x,
      thankYouFocalY: y,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setError('Please enter a magazine issue name.');
      return;
    }
    onSave({
      ...draft,
      name: draft.name.trim(),
      year: Number(draft.year) || getComingJanuaryYear(),
      updatedAt: Date.now(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="font-heading text-base font-bold" style={{ color: '#1F2A44' }}>
              {mode === 'create' ? 'Create New Magazine Issue' : 'Issue Settings'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {mode === 'create'
                ? 'Starts with an empty chapter list ready for multi-file .docx / .pdf imports.'
                : 'Customize issue name, month, editor note, chapter flow, cover & Thank-You background.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-200/70">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">Magazine Name</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="e.g., AI Innovation"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-[#F26522] outline-none text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Month</label>
              <select
                value={draft.month}
                onChange={(e) => update('month', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Year</label>
              <input
                type="number"
                min={2020}
                max={2100}
                value={draft.year}
                onChange={(e) => update('year', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chapter Start</label>
              <select
                value={draft.chapterStart || 'new-page'}
                onChange={(e) => update('chapterStart', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="new-page">New page (Default)</option>
                <option value="continue">Continue on same page</option>
              </select>
            </div>
          </div>

          {/* Accent Color */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              Issue Accent Color
            </div>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => update('accentColor', p.value)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                    (draft.accentColor || '#F26522') === p.value
                      ? 'border-slate-900 bg-slate-100'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: p.value }} />
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Editor's Note */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Editor&apos;s Note / Foreword (optional — hidden if empty)
            </label>
            <textarea
              rows={3}
              value={draft.editorNote || ''}
              onChange={(e) => update('editorNote', e.target.value)}
              placeholder="Write a brief welcome message or foreword for this issue..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-[#F26522] outline-none text-xs leading-relaxed"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={draft.editorSignatureName || ''}
                onChange={(e) => update('editorSignatureName', e.target.value)}
                placeholder="Editor Signature Name (optional)"
                className="px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#F26522] outline-none text-xs"
              />
              <input
                type="text"
                value={draft.editorSignatureDesignation || ''}
                onChange={(e) => update('editorSignatureDesignation', e.target.value)}
                placeholder="Editor Designation (optional)"
                className="px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#F26522] outline-none text-xs"
              />
            </div>
          </div>

          {mode === 'edit' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Front Cover Image (Robot default + focal point + Show title toggle) */}
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Front Cover Image</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          frontCoverImage: DEFAULT_FRONT_COVER,
                          frontCoverFocalX: 50,
                          frontCoverFocalY: 50,
                        }))
                      }
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600"
                    >
                      Default
                    </button>
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F26522] text-white"
                    >
                      Change
                    </button>
                  </div>
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePickCover(f);
                    e.target.value = '';
                  }}
                />
                <div
                  onPointerDown={handleFrontFocalDrag}
                  onPointerMove={handleFrontFocalDrag}
                  title="Drag to set front cover focal point"
                  className="relative aspect-[3/4] max-h-[160px] mx-auto rounded-lg overflow-hidden border border-slate-200 bg-slate-900 cursor-crosshair"
                >
                  <img
                    src={draft.frontCoverImage || DEFAULT_FRONT_COVER}
                    alt="Front cover preview"
                    draggable={false}
                    className="w-full h-full object-cover"
                    style={{
                      objectPosition: `${draft.frontCoverFocalX ?? 50}% ${draft.frontCoverFocalY ?? 50}%`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded-full border-2 border-white bg-[#F26522] shadow absolute"
                    style={{
                      left: `${draft.frontCoverFocalX ?? 50}%`,
                      top: `${draft.frontCoverFocalY ?? 50}%`,
                    }}
                  />
                </div>
                <label className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer pt-1">
                  <span>Show title on cover</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.showTitleOnCover)}
                    onChange={(e) => update('showTitleOnCover', e.target.checked)}
                    className="accent-[#F26522]"
                  />
                </label>
              </div>

              {/* Back Cover Image (Campus default + focal point + College chip toggle) */}
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Back Cover Image</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          backCoverImage: DEFAULT_BACK_COVER,
                          thankYouImage: DEFAULT_BACK_COVER,
                          backCoverFocalX: 50,
                          backCoverFocalY: 45,
                        }))
                      }
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-teal-200 text-teal-800"
                    >
                      Campus
                    </button>
                    <button
                      type="button"
                      onClick={() => tyInputRef.current?.click()}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F26522] text-white"
                    >
                      Change
                    </button>
                  </div>
                </div>
                <input
                  ref={tyInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePickThankYou(f);
                    e.target.value = '';
                  }}
                />
                {draft.backCoverImage || (draft.thankYouImage && draft.thankYouImage !== 'none') ? (
                  <div
                    onPointerDown={handleFocalDrag}
                    onPointerMove={handleFocalDrag}
                    title="Drag to set back cover focal point"
                    className="relative aspect-[3/4] max-h-[160px] mx-auto rounded-lg overflow-hidden border border-slate-200 bg-slate-900 cursor-crosshair"
                  >
                    <img
                      src={draft.backCoverImage || draft.thankYouImage || DEFAULT_BACK_COVER}
                      alt="Back cover preview"
                      draggable={false}
                      className="w-full h-full object-cover"
                      style={{
                        objectPosition: `${draft.backCoverFocalX ?? draft.thankYouFocalX ?? 50}% ${draft.backCoverFocalY ?? draft.thankYouFocalY ?? 45}%`,
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded-full border-2 border-white bg-[#F26522] shadow absolute"
                      style={{
                        left: `${draft.backCoverFocalX ?? draft.thankYouFocalX ?? 50}%`,
                        top: `${draft.backCoverFocalY ?? draft.thankYouFocalY ?? 45}%`,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, backCoverImage: '', thankYouImage: 'none' }))
                      }
                      className="absolute top-1.5 right-1.5 p-1 rounded bg-white/95 text-rose-600 shadow"
                      title="Reset to default"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => tyInputRef.current?.click()}
                    className="w-full aspect-[3/4] max-h-[160px] rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500 text-xs bg-white"
                  >
                    <ImagePlus className="w-5 h-5 mb-1" />
                    Add Back Cover
                  </button>
                )}
                <label className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer pt-1">
                  <span>Show college chip on back cover</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.showBackCoverChip)}
                    onChange={(e) => update('showBackCoverChip', e.target.checked)}
                    className="accent-[#F26522]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <span>Show QR code on back cover</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.showBackCoverQr)}
                    onChange={(e) => update('showBackCoverQr', e.target.checked)}
                    className="accent-[#F26522]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <span>Show &quot;About the College&quot; card</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.showBackCoverAbout)}
                    onChange={(e) => update('showBackCoverAbout', e.target.checked)}
                    className="accent-[#F26522]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg text-white text-xs font-semibold shadow-sm"
            style={{ backgroundColor: draft.accentColor || '#F26522' }}
          >
            {mode === 'create' ? 'Create Issue' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
