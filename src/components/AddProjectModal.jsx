import React, { useRef, useState } from 'react';
import {
  FileUp,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { PROJECT_CATEGORIES, createEmptyProjectDraft } from '../data/projects';
import { fileToDataUrl, parseProjectDocument } from '../utils/docParser';
import { detectImageTone, readAndOptimizeBackgroundImage } from '../utils/imageUpload';
import { enhanceImageAsset } from '../utils/imageEnhancer';

const SECTION_FIELDS = [
  { key: 'abstract', label: '1. Abstract', hint: 'Single paragraph (~100–200 words): problem, approach, results, outcome.' },
  { key: 'introduction', label: '2. Introduction', hint: 'Background, problem statement, motivation, and objectives.' },
  { key: 'architecture', label: '3. Block Diagram / Architecture', hint: 'Overall architecture, main components, and information flow.' },
  { key: 'algorithm', label: '4. Algorithm or Proposed Model', hint: 'Working steps, input, processing, technologies & models used.' },
  { key: 'results', label: '5. Results', hint: 'Key results, observations, and performance metrics from source paper.' },
  { key: 'applications', label: '6. Real-Time Applications', hint: 'Practical areas and real-world use cases.' },
  { key: 'conclusion', label: '7. Conclusion', hint: 'Summary of work completed, findings, and future improvements.' },
  { key: 'references', label: 'References (Optional)', hint: 'Include only if available in the original project paper.' },
];

export function AddProjectModal({ initialProject, onClose, onSave }) {
  const docInputRef = useRef(null);
  const thumbInputRef = useRef(null);
  const archInputRef = useRef(null);
  const resultsImgInputRef = useRef(null);
  const thankYouBgInputRef = useRef(null);

  const [tab, setTab] = useState('upload'); // 'upload' | 'sections' | 'media'
  const [parsing, setParsing] = useState(false);
  const [enhanceProgress, setEnhanceProgress] = useState(null); // { index, total, label }
  const [enhancingKey, setEnhancingKey] = useState(null);
  const [status, setStatus] = useState(null); // { type: 'ok' | 'err', message }
  const [dragActive, setDragActive] = useState(false);

  const [draft, setDraft] = useState(() => {
    if (initialProject) {
      return {
        ...createEmptyProjectDraft(),
        ...initialProject,
        studentsText: Array.isArray(initialProject.students)
          ? initialProject.students.join('\n')
          : initialProject.studentsText || '',
      };
    }
    return createEmptyProjectDraft();
  });

  // Editable comparison table state
  const [tableRowsText, setTableRowsText] = useState(() => {
    const tbl = initialProject?.comparisonTable;
    if (!tbl?.headers?.length) return '';
    return [tbl.headers.join(' | '), ...(tbl.rows || []).map((r) => r.join(' | '))].join('\n');
  });

  const handleField = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const processDocumentFile = async (file) => {
    if (!file) return;
    setParsing(true);
    setEnhanceProgress(null);
    setStatus(null);
    try {
      const parsed = await parseProjectDocument(file);
      const rawImgs = parsed.extractedImages || [];
      const imgNames = parsed.extractedImageNames || [];

      // Immediately show extracted text so the user is never blocked while images enhance
      setDraft((prev) => ({
        ...prev,
        ...parsed,
        thumbnail: parsed.thumbnail || prev.thumbnail,
        coverLogo: parsed.coverLogo || parsed.thumbnail || prev.coverLogo,
        architectureImage: parsed.architectureImage || prev.architectureImage,
        resultImages: parsed.resultImages?.length ? parsed.resultImages : prev.resultImages,
        title: parsed.title || prev.title,
        department: parsed.department || prev.department,
        guide: parsed.guide || prev.guide,
        studentsText: parsed.studentsText || prev.studentsText,
      }));
      if (parsed.comparisonTable?.headers?.length) {
        const tbl = parsed.comparisonTable;
        setTableRowsText([tbl.headers.join(' | '), ...tbl.rows.map((r) => r.join(' | '))].join('\n'));
      }

      // Run Auto-Enhance Pipeline in background Web Worker for all figures (skip index 0 poster if desired? Enhance all!)
      if (rawImgs.length > 0) {
        const figMeta = {};
        const enhancedAll = [];
        let cacheHits = 0;

        for (let i = 0; i < rawImgs.length; i++) {
          const figKey = i === 0 ? 'cover' : i === 1 ? 'architecture' : `result-${i - 2}`;
          setEnhanceProgress({
            index: i + 1,
            total: rawImgs.length,
            label: `Enhancing figure ${i + 1} of ${rawImgs.length}…`,
          });

          const res = await enhanceImageAsset(rawImgs[i], { sharpness: 'normal' });
          if (res.fromCache) cacheHits++;
          enhancedAll.push(res.dataUrl);
          figMeta[figKey] = {
            ...res,
            name: imgNames[i] || `Figure ${i + 1}`,
            useOriginal: false,
          };
        }

        setEnhanceProgress(null);
        setDraft((prev) => ({
          ...prev,
          thumbnail: enhancedAll[0] || prev.thumbnail,
          coverLogo: enhancedAll[0] || prev.coverLogo,
          architectureImage: enhancedAll[1] || prev.architectureImage,
          resultImages: enhancedAll.length > 2 ? enhancedAll.slice(2, 8) : prev.resultImages,
          figureMeta: { ...(prev.figureMeta || {}), ...figMeta },
        }));

        const cacheNote = cacheHits > 0 ? ` (${cacheHits} loaded instantly from cache)` : '';
        setStatus({
          type: 'ok',
          message: `Loaded "${file.name}" (${parsed.rawCharacterCount.toLocaleString()} chars, ${rawImgs.length} figure(s) auto-enhanced${cacheNote}). Check the Figure Quality Report in Tab 3!`,
        });
      } else {
        setStatus({
          type: 'ok',
          message: `Loaded "${file.name}" (${parsed.rawCharacterCount.toLocaleString()} chars extracted). Review the template sections and click Save & Open Flipbook!`,
        });
      }
    } catch (err) {
      setStatus({
        type: 'err',
        message: err?.message || 'Could not parse document file.',
      });
    } finally {
      setParsing(false);
      setEnhanceProgress(null);
    }
  };

  // Re-enhance an individual figure with stronger sharpening / custom sharpness level
  const handleReEnhanceFigure = async (figKey, { sharpness = 'normal', stronger = false } = {}) => {
    const existing = draft.figureMeta?.[figKey];
    const sourceUrl =
      existing?.originalUrl ||
      (figKey === 'architecture'
        ? draft.architectureImage
        : figKey === 'cover'
        ? draft.coverLogo || draft.thumbnail
        : draft.resultImages?.[parseInt(figKey.replace('result-', ''), 10)]);
    if (!sourceUrl) return;

    setEnhancingKey(figKey);
    try {
      const res = await enhanceImageAsset(sourceUrl, { sharpness, stronger });
      setDraft((prev) => {
        const nextMeta = {
          ...(prev.figureMeta || {}),
          [figKey]: {
            ...res,
            name: existing?.name || figKey,
            useOriginal: false,
          },
        };
        const patch = { figureMeta: nextMeta };
        if (figKey === 'cover') {
          patch.coverLogo = res.dataUrl;
          patch.thumbnail = res.dataUrl;
        } else if (figKey === 'architecture') {
          patch.architectureImage = res.dataUrl;
        } else if (figKey.startsWith('result-')) {
          const idx = parseInt(figKey.replace('result-', ''), 10);
          const list = [...(prev.resultImages || [])];
          if (idx >= 0 && idx < list.length) list[idx] = res.dataUrl;
          patch.resultImages = list;
        }
        return { ...prev, ...patch };
      });
    } finally {
      setEnhancingKey(null);
    }
  };

  const handleToggleOriginalFigure = (figKey) => {
    const meta = draft.figureMeta?.[figKey];
    if (!meta?.originalUrl || !meta?.dataUrl) return;
    const nextUseOriginal = !meta.useOriginal;
    const chosenUrl = nextUseOriginal ? meta.originalUrl : meta.dataUrl;
    setDraft((prev) => {
      const patch = {
        figureMeta: {
          ...(prev.figureMeta || {}),
          [figKey]: { ...meta, useOriginal: nextUseOriginal },
        },
      };
      if (figKey === 'cover') {
        patch.coverLogo = chosenUrl;
        patch.thumbnail = chosenUrl;
      } else if (figKey === 'architecture') {
        patch.architectureImage = chosenUrl;
      } else if (figKey.startsWith('result-')) {
        const idx = parseInt(figKey.replace('result-', ''), 10);
        const list = [...(prev.resultImages || [])];
        if (idx >= 0 && idx < list.length) list[idx] = chosenUrl;
        patch.resultImages = list;
      }
      return { ...prev, ...patch };
    });
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processDocumentFile(file);
  };

  const handleImagePick = async (e, targetKey) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      if (targetKey === 'resultImages') {
        const urls = await Promise.all(files.slice(0, 4).map(fileToDataUrl));
        setDraft((prev) => ({
          ...prev,
          resultImages: [...(prev.resultImages || []), ...urls].slice(0, 6),
        }));
      } else {
        const url = await fileToDataUrl(files[0]);
        setDraft((prev) => ({ ...prev, [targetKey]: url }));
      }
    } catch {
      setStatus({ type: 'err', message: 'Could not read image file.' });
    }
    e.target.value = '';
  };

  const handleThankYouBgPick = async (file) => {
    if (!file) return;
    try {
      const optimized = await readAndOptimizeBackgroundImage(file);
      const tone = await detectImageTone(optimized);
      setDraft((prev) => ({
        ...prev,
        thankYouBg: optimized,
        thankYouTone: tone,
        thankYouFocalX: prev.thankYouFocalX ?? 50,
        thankYouFocalY: prev.thankYouFocalY ?? 50,
        thankYouPanelAlign: prev.thankYouPanelAlign || 'left',
      }));
      setStatus({ type: 'ok', message: `Thank-You background image ready (${tone === 'light' ? 'light' : 'dark'} glass selected automatically for contrast).` });
    } catch (err) {
      setStatus({ type: 'err', message: err?.message || 'Could not load Thank-You background image.' });
    }
  };

  const handleFocalDrag = (e) => {
    if (e.buttons !== 1 && e.type === 'pointermove') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
    setDraft((prev) => ({ ...prev, thankYouFocalX: x, thankYouFocalY: y }));
  };

  const parseComparisonTable = () => {
    const lines = tableRowsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return null;
    const rows = lines.map((l) => l.split('|').map((c) => c.trim()));
    return {
      headers: rows[0],
      rows: rows.slice(1),
    };
  };

  const handleSubmit = (e, openImmediately = false) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) {
      setTab('upload');
      setStatus({ type: 'err', message: 'Please enter a project title (or upload a document).' });
      return;
    }

    const students = draft.studentsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    const summary =
      draft.summary.trim() ||
      draft.abstract.trim().slice(0, 190) ||
      'Project documentation formatted to the official Dr. RVR NRI Institute of Technology template.';

    const projectRecord = {
      ...draft,
      title,
      summary,
      students,
      department: draft.department.trim(),
      guide: draft.guide.trim(),
      comparisonTable: parseComparisonTable() || draft.comparisonTable || null,
      thumbnail: draft.coverLogo || draft.thumbnail,
      coverLogo: draft.coverLogo || draft.thumbnail,
      createdAt: draft.createdAt || Date.now(),
      updatedAt: Date.now(),
      isTemplateGuide: false,
    };

    onSave(projectRecord, openImmediately);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-sky-50/70 via-white to-purple-50/70 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-base font-bold text-slate-900">
              {initialProject ? 'Edit Project Flipbook' : 'Add Project Document (.docx / .pdf / .txt)'}
            </h2>
            <p className="text-[11px] text-slate-500">
              Automatically mapped into the official Dr. RVR NRI Institute of Technology 10-page template
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-2.5 border-b border-slate-200 flex items-center gap-1 bg-slate-50/60">
          {[
            { id: 'upload', label: '1. Upload Doc & Details' },
            { id: 'sections', label: '2. Template Sections' },
            { id: 'media', label: '3. Images & Table' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <form onSubmit={(e) => handleSubmit(e, false)} className="flex-1 overflow-y-auto p-5 space-y-4">
          {status && (
            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                status.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {status.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-4">
              {/* Document Drag & Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => docInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && docInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all ${
                  dragActive
                    ? 'border-indigo-500 bg-indigo-50/70'
                    : 'border-indigo-200 hover:border-indigo-400 bg-gradient-to-br from-sky-50/40 via-white to-purple-50/40'
                }`}
              >
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".docx,.pdf,.txt,.md,.doc"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) processDocumentFile(f);
                    e.target.value = '';
                  }}
                />
                <div className="w-12 h-12 rounded-2xl bg-indigo-100/80 text-indigo-600 mx-auto flex items-center justify-center mb-3">
                  {parsing ? <Loader2 className="w-6 h-6 animate-spin" /> : <FileUp className="w-6 h-6" />}
                </div>
                <p className="text-sm font-bold text-slate-800">
                  {enhanceProgress
                    ? enhanceProgress.label
                    : parsing
                    ? 'Extracting text, original media & tables…'
                    : 'Click to browse or drag & drop your project document'}
                </p>
                {enhanceProgress && (
                  <div className="mt-3 max-w-xs mx-auto">
                    <div className="w-full h-2 rounded-full bg-indigo-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.round((enhanceProgress.index / enhanceProgress.total) * 100)}%`,
                          background: 'linear-gradient(90deg, #F26522 0%, #0E7C7B 100%)',
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] font-semibold text-indigo-700">
                      Lanczos-3 upscaling · Auto-crop margins · Unsharp mask · Lossless PNG
                    </p>
                  </div>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  Supports <span className="font-semibold text-indigo-700">.docx</span>,{' '}
                  <span className="font-semibold text-indigo-700">.pdf</span>,{' '}
                  <span className="font-semibold text-indigo-700">.txt</span>, and{' '}
                  <span className="font-semibold text-indigo-700">.md</span> files (saved locally in your browser)
                </p>
                <p className="mt-1.5 text-[10.5px] text-slate-400">
                  Note: For older binary <code>.doc</code> files, re-save in Word as <code>.docx</code> or <code>.pdf</code>, or paste sections in Tab 2.
                </p>
              </div>

              {draft.sourceFileName && (
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-indigo-500" />
                  Attached source: <strong className="text-slate-700">{draft.sourceFileName}</strong>
                </div>
              )}

              {/* Core Metadata Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Project Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => handleField('title', e.target.value)}
                    placeholder="Enter actual project title from your paper"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={draft.category}
                    onChange={(e) => handleField('category', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm bg-white"
                  >
                    {PROJECT_CATEGORIES.filter((c) => c !== 'All' && c !== 'Official Template').map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={draft.department}
                    onChange={(e) => handleField('department', e.target.value)}
                    placeholder="e.g., CSE / AI & ML / ECE"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Academic Year (optional)
                  </label>
                  <input
                    type="text"
                    value={draft.academicYear || ''}
                    onChange={(e) => handleField('academicYear', e.target.value)}
                    placeholder="e.g., 2025–2026"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Guide Details (optional — only if in source doc)
                  </label>
                  <input
                    type="text"
                    value={draft.guide}
                    onChange={(e) => handleField('guide', e.target.value)}
                    placeholder="Leave blank if not specified"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student Names & Roll Nos. (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.studentsText}
                    onChange={(e) => handleField('studentsText', e.target.value)}
                    placeholder={'Student Name - Roll No.\nStudent Name 2 - Roll No.'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Short Card Summary (2–3 lines)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.summary}
                    onChange={(e) => handleField('summary', e.target.value)}
                    placeholder="Auto-filled from Abstract if left empty"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'sections' && (
            <div className="space-y-3.5">
              {SECTION_FIELDS.map((field) => (
                <div key={field.key}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-800">{field.label}</label>
                    <span className="text-[10px] text-slate-400">{field.hint}</span>
                  </div>
                  <textarea
                    rows={field.key === 'references' ? 2 : 3}
                    value={draft[field.key] || ''}
                    onChange={(e) => handleField(field.key, e.target.value)}
                    placeholder={field.hint}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-xs leading-relaxed"
                  />
                </div>
              ))}
            </div>
          )}

          {tab === 'media' && (
            <div className="space-y-4">
              {/* Auto-Enhanced Figure Quality Report */}
              {draft.figureMeta && Object.keys(draft.figureMeta).length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold mb-2" style={{ color: '#1F2A44' }}>
                    <Sparkles className="w-4 h-4" style={{ color: '#F26522' }} />
                    Figure Quality Report (Auto-Enhanced)
                  </div>
                  <div className="space-y-2">
                    {Object.entries(draft.figureMeta).map(([figKey, meta]) => {
                      const readable = Boolean(meta.readable);
                      const isBusy = enhancingKey === figKey;
                      return (
                        <div
                          key={figKey}
                          className="rounded-lg bg-white border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900 truncate">
                                {meta.name || figKey}
                              </span>
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase"
                                style={{
                                  backgroundColor: meta.kind === 'diagram' ? '#e6f4f4' : '#eef2ff',
                                  color: meta.kind === 'diagram' ? '#0E7C7B' : '#1F2A44',
                                }}
                              >
                                {meta.kind || 'image'}
                              </span>
                              {meta.fromCache && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  cached
                                </span>
                              )}
                              {meta.cropped && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  auto-cropped
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-600 tabular-nums">
                              <span>
                                Original: <strong>{meta.origWidth}×{meta.origHeight}</strong>
                              </span>
                              <span>
                                Enhanced: <strong>{meta.enhancedWidth}×{meta.enhancedHeight}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                {readable ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                )}
                                Min text: <strong>{meta.estMinTextPx || 14}px</strong>{' '}
                                {readable ? '(readable)' : '(small — consider Re-enhance)'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label={`Sharpness for ${figKey}`}
                              value={meta.sharpness || 'normal'}
                              disabled={isBusy}
                              onChange={(e) =>
                                handleReEnhanceFigure(figKey, { sharpness: e.target.value })
                              }
                              className="px-2 py-1 rounded border border-slate-200 bg-white text-[10px] font-medium"
                            >
                              <option value="low">Sharp: Low</option>
                              <option value="normal">Sharp: Normal</option>
                              <option value="high">Sharp: High</option>
                            </select>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReEnhanceFigure(figKey, { sharpness: 'high', stronger: true })}
                              className="px-2 py-1 rounded bg-[#F26522] hover:opacity-90 text-white text-[10px] font-semibold disabled:opacity-50"
                            >
                              {isBusy ? 'Enhancing…' : 'Re-enhance (stronger)'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleOriginalFigure(figKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {meta.useOriginal ? 'Use enhanced' : 'Use original'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Project Logo / Cover Thumbnail */}
                <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-xs font-bold text-slate-800 mb-1">Project Logo / Cover Image</div>
                  <p className="text-[10.5px] text-slate-500 mb-2.5">
                    Shown whole and uncropped on the collection card & Page 1 cover.
                  </p>
                  <input
                    ref={thumbInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImagePick(e, 'coverLogo')}
                  />
                  {draft.coverLogo || draft.thumbnail ? (
                    <div className="space-y-2">
                      <div className="relative rounded-lg overflow-hidden border border-slate-200 aspect-[1/1] bg-slate-100">
                        <img
                          src={draft.coverLogo || draft.thumbnail}
                          alt="Full-bleed cover preview"
                          className="w-full h-full object-cover"
                          style={{
                            objectPosition: `${draft.coverFocalX ?? 50}% ${draft.coverFocalY ?? 50}%`,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            handleField('coverLogo', '');
                            handleField('thumbnail', '');
                          }}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/95 text-rose-600 shadow border border-slate-200"
                          title="Remove logo image"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => thumbInputRef.current?.click()}
                          className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-white/95 hover:bg-indigo-50 text-indigo-700 text-[10px] font-semibold shadow border border-indigo-200"
                        >
                          Replace
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-600">
                        <label className="flex flex-col gap-0.5">
                          <span>Focus X ({draft.coverFocalX ?? 50}%)</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={draft.coverFocalX ?? 50}
                            onChange={(e) => handleField('coverFocalX', Number(e.target.value))}
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span>Focus Y ({draft.coverFocalY ?? 50}%)</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={draft.coverFocalY ?? 50}
                            onChange={(e) => handleField('coverFocalY', Number(e.target.value))}
                          />
                        </label>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => thumbInputRef.current?.click()}
                      className="w-full aspect-[16/10] rounded-lg border-2 border-dashed border-slate-300 hover:border-indigo-400 flex flex-col items-center justify-center text-slate-500 hover:text-indigo-600 transition-colors bg-white"
                    >
                      <ImagePlus className="w-5 h-5 mb-1" />
                      <span className="text-[11px] font-medium">Add Project Logo Image</span>
                    </button>
                  )}
                </div>

                {/* Architecture Image */}
                <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-xs font-bold text-slate-800 mb-1">Block Diagram / Architecture Image</div>
                  <p className="text-[10.5px] text-slate-500 mb-2.5">Displayed on Page 5 (Block Diagram / Architecture).</p>
                  <input
                    ref={archInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImagePick(e, 'architectureImage')}
                  />
                  {draft.architectureImage ? (
                    <div className="space-y-2">
                      <div className="relative rounded-lg overflow-hidden border border-slate-200 aspect-[16/10] bg-white p-1.5">
                        <img src={draft.architectureImage} alt="Architecture preview" className="w-full h-full object-contain" />
                        <button
                          type="button"
                          onClick={() => handleField('architectureImage', '')}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/90 text-rose-600 shadow"
                          title="Remove diagram"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <label className="block text-[10.5px] font-semibold text-slate-700">
                        Figure Display Width
                        <select
                          value={draft.figureWidths?.architecture || 'full'}
                          onChange={(e) =>
                            handleField('figureWidths', {
                              ...(draft.figureWidths || {}),
                              architecture: e.target.value,
                            })
                          }
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="full">Full width (100% — Default)</option>
                          <option value="large">Large (80%)</option>
                          <option value="medium">Medium (60%)</option>
                        </select>
                      </label>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => archInputRef.current?.click()}
                      className="w-full aspect-[16/10] rounded-lg border-2 border-dashed border-slate-300 hover:border-indigo-400 flex flex-col items-center justify-center text-slate-500 hover:text-indigo-600 transition-colors bg-white"
                    >
                      <ImagePlus className="w-5 h-5 mb-1" />
                      <span className="text-[11px] font-medium">Upload Architecture Diagram</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Extra Result Screenshots */}
              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-xs font-bold text-slate-800">Result Screenshots (optional)</div>
                    <p className="text-[10.5px] text-slate-500">Adds a Screenshots gallery page automatically when uploaded.</p>
                  </div>
                  <input
                    ref={resultsImgInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleImagePick(e, 'resultImages')}
                  />
                  <button
                    type="button"
                    onClick={() => resultsImgInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-indigo-400 text-xs font-medium text-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Image
                  </button>
                </div>
                {draft.resultImages?.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {draft.resultImages.map((src, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="relative rounded-lg overflow-hidden border border-slate-200 aspect-[4/3] bg-white p-1 flex items-center justify-center">
                          <img src={src} alt={`Result ${idx + 1}`} className="max-w-full max-h-full w-auto h-auto object-contain" />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                resultImages: prev.resultImages.filter((_, i) => i !== idx),
                              }))
                            }
                            className="absolute top-1 right-1 p-1 rounded-full bg-white/90 text-rose-600 shadow"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <select
                          aria-label={`Screenshot ${idx + 1} width`}
                          value={draft.figureWidths?.[`result-${idx}`] || 'full'}
                          onChange={(e) =>
                            handleField('figureWidths', {
                              ...(draft.figureWidths || {}),
                              [`result-${idx}`]: e.target.value,
                            })
                          }
                          className="w-full px-1.5 py-1 rounded border border-slate-200 bg-white text-[9.5px]"
                        >
                          <option value="full">100% width</option>
                          <option value="large">80% width</option>
                          <option value="medium">60% width</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Thank-You Page Background Image (per flip book) */}
              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Thank-You Page Background Image (per book)
                    </div>
                    <p className="text-[10.5px] text-slate-500">
                      JPG, PNG or WebP up to 15 MB. Drag on the preview to set focal point.
                    </p>
                  </div>
                  <input
                    ref={thankYouBgInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleThankYouBgPick(f);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({
                          ...prev,
                          thankYouBg: '/images/campus-thankyou.jpg',
                          thankYouTone: 'light',
                          thankYouFocalX: 50,
                          thankYouFocalY: 45,
                          thankYouPanelAlign: prev.thankYouPanelAlign || 'left',
                        }));
                        setStatus({ type: 'ok', message: 'Selected official Dr. RVR NRI campus photo for Thank-You page.' });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-teal-300 hover:bg-teal-50 text-[10.5px] font-semibold text-teal-800"
                    >
                      Use Campus Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => thankYouBgInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg bg-[#F26522] hover:opacity-90 text-white text-[10.5px] font-semibold"
                    >
                      {draft.thankYouBg && draft.thankYouBg !== 'none' ? 'Replace' : 'Upload Image'}
                    </button>
                  </div>
                </div>

                {draft.thankYouBg && draft.thankYouBg !== 'none' ? (
                  <div className="mt-2.5 space-y-2.5">
                    <div
                      onPointerDown={handleFocalDrag}
                      onPointerMove={handleFocalDrag}
                      title="Drag to set focal point"
                      className="relative w-full aspect-[16/9] rounded-lg overflow-hidden border border-slate-300 bg-slate-900 cursor-crosshair select-none"
                    >
                      <img
                        src={draft.thankYouBg}
                        alt="Thank-You background preview"
                        draggable={false}
                        className="w-full h-full object-cover"
                        style={{
                          objectPosition: `${draft.thankYouFocalX ?? 50}% ${draft.thankYouFocalY ?? 50}%`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white bg-[#F26522] shadow-md absolute"
                        style={{
                          left: `${draft.thankYouFocalX ?? 50}%`,
                          top: `${draft.thankYouFocalY ?? 50}%`,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            thankYouBg: 'none',
                          }))
                        }
                        className="absolute top-2 right-2 px-2 py-1 rounded-md bg-white/95 hover:bg-rose-50 text-rose-600 text-[10px] font-semibold shadow border border-slate-200 flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[10.5px]">
                      <label className="font-semibold text-slate-700">
                        Thank-You Panel Position
                        <select
                          value={draft.thankYouPanelAlign || 'left'}
                          onChange={(e) => handleField('thankYouPanelAlign', e.target.value)}
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="left">Left (Default)</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </label>
                      <label className="font-semibold text-slate-700">
                        Glass Panel Contrast
                        <select
                          value={draft.thankYouTone || 'light'}
                          onChange={(e) => handleField('thankYouTone', e.target.value)}
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="light">Light Glass (Navy Text)</option>
                          <option value="dark">Dark Glass (White Text)</option>
                        </select>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleThankYouBgPick(f);
                    }}
                    onClick={() => thankYouBgInputRef.current?.click()}
                    className="mt-2 rounded-lg border-2 border-dashed border-slate-300 hover:border-[#F26522] bg-white p-4 text-center cursor-pointer transition-colors"
                  >
                    <ImagePlus className="w-5 h-5 mx-auto text-slate-400 mb-1" />
                    <div className="text-[11px] font-semibold text-slate-700">
                      Drag & drop a background image or click &ldquo;Use Campus Photo&rdquo;
                    </div>
                  </div>
                )}
              </div>

              {/* Comparison Table Editor */}
              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                <div className="text-xs font-bold text-slate-800 mb-1">
                  Comparison Table (optional — pipe <code>|</code> separated)
                </div>
                <p className="text-[10.5px] text-slate-500 mb-2">
                  Auto-extracted from <code>.docx</code> tables. First row is header. Use only real source data.
                </p>
                <textarea
                  rows={4}
                  value={tableRowsText}
                  onChange={(e) => setTableRowsText(e.target.value)}
                  placeholder={'Metric | Existing Approach | Proposed Project\nAccuracy | 84% | 92%'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-xs font-mono"
                />
              </div>
            </div>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => handleSubmit(e, false)}
              className="px-4 py-2 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold transition-colors"
            >
              Save to Collection
            </button>
            <button
              type="button"
              onClick={(e) => handleSubmit(e, true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Save & Open Flipbook
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
