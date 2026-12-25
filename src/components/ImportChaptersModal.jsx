import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  FileUp,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEPARTMENTS,
  estimateTagsFromText,
  formatIssueLabel,
} from '../data/magazines';
import { parseProjectDocument } from '../utils/docParser';
import { enhanceImageAsset } from '../utils/imageEnhancer';

/**
 * Multi-file Chapter Importer:
 *  - Asks "Add to which issue?" (default = currently selected issue)
 *  - Accepts 1 or many .docx / .pdf / .txt / .md files at once (drag-and-drop or multi-select)
 *  - Parses text/tables/original media, runs Auto-Enhance Web Worker with progress bar,
 *    and lets the user edit title / author / roll no / department / tags per chapter before saving.
 */
export function ImportChaptersModal({
  magazines,
  defaultMagazineId,
  existingChaptersCount = 0,
  onClose,
  onImportChapters,
}) {
  const fileInputRef = useRef(null);
  const [targetMagId, setTargetMagId] = useState(
    defaultMagazineId || magazines[0]?.id || ''
  );
  const [pending, setPending] = useState([]); // array of parsed chapter drafts
  const [busy, setBusy] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) =>
      /\.(docx|pdf|txt|md)$/i.test(f.name)
    );
    if (!files.length) {
      setError('Please select one or more .docx, .pdf, .txt, or .md files.');
      return;
    }

    setBusy(true);
    setError('');
    const added = [];
    let failedCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgressLabel(`Reading file ${i + 1} of ${files.length}: ${file.name}`);
      setProgressPct(Math.round(((i + 0.15) / files.length) * 100));

      try {
        const parsed = await parseProjectDocument(file);
        const rawImgs = parsed.extractedImages || [];
        const imgNames = parsed.extractedImageNames || [];

        let enhancedAll = rawImgs;
        const figureMeta = {};
        if (rawImgs.length > 0) {
          enhancedAll = [];
          for (let j = 0; j < rawImgs.length; j++) {
            setProgressLabel(
              `File ${i + 1}/${files.length} · Enhancing figure ${j + 1} of ${rawImgs.length}…`
            );
            const res = await enhanceImageAsset(rawImgs[j], { sharpness: 'normal' });
            enhancedAll.push(res.dataUrl);
            const figKey = j === 0 ? 'cover' : j === 1 ? 'architecture' : `result-${j - 2}`;
            figureMeta[figKey] = {
              ...res,
              name: imgNames[j] || `Figure ${j + 1}`,
              useOriginal: false,
            };
          }
        }

        const studentsArr = String(parsed.studentsText || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        const deptGuess = DEPARTMENTS.includes(parsed.department)
          ? parsed.department
          : parsed.department
          ? parsed.department
          : 'AI & ML';
        const tags = estimateTagsFromText(
          `${parsed.title} ${parsed.abstract} ${parsed.introduction}`,
          deptGuess,
          parsed.category
        );

        added.push({
          id: `ch-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          title: parsed.title || file.name.replace(/\.[^.]+$/, ''),
          author: studentsArr.join(' · '),
          rollNo: '',
          students: studentsArr,
          guide: parsed.guide || '',
          department: deptGuess,
          category: deptGuess,
          tags,
          summary: parsed.summary || '',
          abstract: parsed.abstract || '',
          introduction: parsed.introduction || '',
          architecture: parsed.architecture || '',
          algorithm: parsed.algorithm || '',
          results: parsed.results || '',
          comparisonTable: parsed.comparisonTable || null,
          applications: parsed.applications || '',
          conclusion: parsed.conclusion || '',
          references: parsed.references || '',
          coverLogo: enhancedAll[0] || '',
          thumbnail: enhancedAll[0] || '',
          architectureImage: enhancedAll[1] || '',
          resultImages: enhancedAll.slice(2, 8),
          figureMeta,
          figureWidths: {},
          sourceFileName: file.name,
          hidden: false,
          createdAt: Date.now() + i,
          updatedAt: Date.now(),
        });
      } catch (err) {
        failedCount++;
        setError(`Could not parse "${file.name}": ${err?.message || 'Unknown error'}`);
      }

      setProgressPct(Math.round(((i + 1) / files.length) * 100));
    }

    setPending((prev) => [...prev, ...added]);
    setBusy(false);
    setProgressLabel('');
    setProgressPct(0);
    if (added.length > 0 && failedCount === 0) setError('');
  };

  const updateItem = (idx, key, val) => {
    setPending((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [key]: val } : item))
    );
  };

  const removeItem = (idx) => {
    setPending((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirm = () => {
    if (!targetMagId || pending.length === 0) return;
    const prepared = pending.map((item) => ({
      ...item,
      magazineId: targetMagId,
      category: item.department,
      tags: Array.isArray(item.tags)
        ? item.tags
        : String(item.tags || '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
    }));
    onImportChapters(targetMagId, prepared);
  };

  const selectedMag = magazines.find((m) => m.id === targetMagId);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-base font-bold" style={{ color: '#1F2A44' }}>
              Import Project Chapters (.docx / .pdf)
            </h2>
            <p className="text-[11px] text-slate-500">
              Select one or multiple project documents — each file becomes one chapter with auto-enhanced figures.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-200/70">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Issue Picker */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center gap-3">
            <label className="text-xs font-bold shrink-0" style={{ color: '#1F2A44' }}>
              Add to which issue?
            </label>
            <select
              value={targetMagId}
              onChange={(e) => setTargetMagId(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800"
            >
              {magazines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {formatIssueLabel(m)}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Multi-file Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => !busy && fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all ${
              dragActive
                ? 'border-[#F26522] bg-orange-50/70'
                : 'border-slate-300 hover:border-[#F26522] bg-slate-50/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".docx,.pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#F26522] mx-auto flex items-center justify-center mb-2.5 border border-orange-200/80">
              {busy ? <Loader2 className="w-6 h-6 animate-spin" /> : <FileUp className="w-6 h-6" />}
            </div>
            <p className="text-sm font-bold text-slate-800">
              {busy
                ? progressLabel || 'Processing documents…'
                : 'Drop one or many .docx / .pdf files here (or click to browse)'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Original full-quality media extracted · Auto-enhanced via Lanczos-3 worker · Cached locally
            </p>
            {busy && (
              <div className="mt-3 max-w-sm mx-auto h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, #F26522 0%, #0E7C7B 100%)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Pending Chapters Editable Preview */}
          {pending.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold" style={{ color: '#1F2A44' }}>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Ready to append {pending.length} chapter{pending.length === 1 ? '' : 's'} to{' '}
                  {selectedMag ? `${selectedMag.name} (${selectedMag.month} ${selectedMag.year})` : 'Issue'}
                </span>
              </div>

              {pending.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-orange-50 text-[#F26522]">
                      Chapter {String(existingChaptersCount + idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[10.5px] text-slate-400 truncate flex-1">
                      {item.sourceFileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Remove from queue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateItem(idx, 'title', e.target.value)}
                      placeholder="Chapter title"
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={item.author}
                      onChange={(e) => updateItem(idx, 'author', e.target.value)}
                      placeholder="Author name & roll number"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <select
                      value={DEPARTMENTS.includes(item.department) ? item.department : 'AI & ML'}
                      onChange={(e) => updateItem(idx, 'department', e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={Array.isArray(item.tags) ? item.tags.join(', ') : item.tags}
                      onChange={(e) => updateItem(idx, 'tags', e.target.value)}
                      placeholder="Tags (comma-separated)"
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px]"
                    />
                  </div>

                  {item.figureMeta && Object.keys(item.figureMeta).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] text-teal-800">
                      <span className="font-semibold">
                        {Object.keys(item.figureMeta).length} figure(s) enhanced
                      </span>
                      {Object.values(item.figureMeta).some((m) => m.fromCache) && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          cache used
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || pending.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-white text-xs font-semibold shadow-sm disabled:opacity-45"
            style={{ backgroundColor: '#F26522' }}
          >
            <FilePlus2 className="w-4 h-4" />
            Add {pending.length || ''} Chapter{pending.length === 1 ? '' : 's'} to Issue
          </button>
        </div>
      </div>
    </div>
  );
}
