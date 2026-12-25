import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  FilePlus2,
  FolderPlus,
  ImagePlus,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_FRONT_COVER,
  DEFAULT_STATIC_COVER,
  formatDateShort,
  formatIssueLabel,
  getDepartmentColor,
  getMonthIndex,
} from '../data/magazines';
import { estimateIssuePageCount } from '../utils/issuePaginator';
import { MagazineCover } from './MagazineCover';

export function OpeningSpread({
  magazines,
  chapters,
  templateProject,
  customLogoSrc,
  selectedMagazineId,
  onSelectMagazine,
  onOpenMagazine,
  onOpenChapter,
  onOpenTemplate,
  onNewIssue,
  onRenameIssue,
  onDeleteIssue,
  onAddProjectToIssue,
  onUploadLogo,
}) {
  const logoInputRef = useRef(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'month'
  const [editLogoVisible, setEditLogoVisible] = useState(false);

  const sortedMagazines = useMemo(() => {
    const list = [...magazines];
    if (sortBy === 'month') {
      list.sort((a, b) => {
        if ((b.year || 0) !== (a.year || 0)) return (b.year || 0) - (a.year || 0);
        return getMonthIndex(a.month) - getMonthIndex(b.month);
      });
    } else {
      list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    }
    return list;
  }, [magazines, sortBy]);

  const q = search.trim().toLowerCase();

  // Search works across issues AND across every project chapter inside them
  const matchingChapters = useMemo(() => {
    if (!q) return [];
    return chapters.filter((ch) => {
      if (ch.hidden) return false;
      return (
        ch.title?.toLowerCase().includes(q) ||
        ch.author?.toLowerCase().includes(q) ||
        ch.department?.toLowerCase().includes(q) ||
        (ch.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [chapters, q]);

  const filteredMagazines = useMemo(() => {
    if (!q) return sortedMagazines;
    const magIdsWithMatchingChapters = new Set(matchingChapters.map((c) => c.magazineId));
    return sortedMagazines.filter((m) => {
      const hitMeta =
        m.name?.toLowerCase().includes(q) ||
        m.month?.toLowerCase().includes(q) ||
        String(m.year || '').includes(q);
      return hitMeta || magIdsWithMatchingChapters.has(m.id);
    });
  }, [sortedMagazines, q, matchingChapters]);

  const getChaptersForMag = (magId) => chapters.filter((c) => c.magazineId === magId && !c.hidden);

  return (
    <div className="min-h-screen lg:h-screen w-screen flex flex-col bg-white overflow-x-hidden">
      <div className="relative flex-1 w-full h-full flex">
        {/* Subtle spine ribbon */}
        <div
          aria-hidden="true"
          className="hidden lg:block absolute left-1/2 -translate-x-1/2 top-0 z-30 pointer-events-none ribbon-shadow"
        >
          <svg width="20" height="44" viewBox="0 0 20 44" fill="none">
            <path d="M0 0H20V44L10 34L0 44V0Z" fill="#F26522" />
          </svg>
        </div>

        {/* Full-screen two-page spread */}
        <div className="relative flex-1 grid grid-cols-1 lg:grid-cols-2 w-full h-full overflow-hidden bg-white">
          <div
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-full w-14 book-gutter-left z-20"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 w-14 book-gutter-right z-20"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1px] bg-slate-300/80 z-20"
          />

          {/* ==================== LEFT SIDE: CLEAN STATIC COVER (HEADER + IMAGE ONLY) ==================== */}
          <section
            className="relative flex flex-col bg-white min-h-[460px] lg:min-h-0 p-0 overflow-hidden"
            onMouseEnter={() => setEditLogoVisible(true)}
            onMouseLeave={() => setEditLogoVisible(false)}
          >
            {/* Hover-only Logo upload control */}
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadLogo(f);
                e.target.value = '';
              }}
            />
            {editLogoVisible && (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                title="Replace college logo"
                className="absolute top-2 right-2 z-30 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/75 hover:bg-[#F26522] text-white text-[10px] font-semibold backdrop-blur-sm transition-colors"
              >
                <ImagePlus className="w-3 h-3" />
                Logo
              </button>
            )}

            {/* ONLY college header at top + clean full-height static image below */}
            <div className="flex-1 min-h-0 w-full overflow-hidden">
              <MagazineCover customLogoSrc={customLogoSrc} coverSrc={DEFAULT_STATIC_COVER} fill />
            </div>

            {/* Bottom action buttons kept cleanly */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onAddProjectToIssue(selectedMagazineId || magazines[0]?.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
                  style={{ backgroundColor: '#F26522' }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Add Project Document (.docx / .pdf)
                </button>
                {templateProject && (
                  <button
                    type="button"
                    onClick={() => onOpenTemplate(templateProject)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-xs font-semibold border transition-colors hover:bg-slate-50"
                    style={{ color: '#1F2A44', borderColor: '#1F2A44' }}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Preview Format
                  </button>
                )}
              </div>
              <span className="text-[10px] font-medium text-slate-400">
                {magazines.length} Issue{magazines.length === 1 ? '' : 's'}
              </span>
            </div>
          </section>

          {/* ==================== RIGHT SIDE: MAGAZINE COLLECTION ==================== */}
          <section className="flex flex-col bg-[#fcfdff] px-5 sm:px-7 py-5 min-h-0 lg:overflow-hidden">
            {/* Header */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-200/80">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: '#0E7C7B' }}>
                  Digital Library
                </div>
                <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900 leading-tight">
                  Magazine Collection
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onNewIssue}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold shadow-sm"
                  style={{ backgroundColor: '#1F2A44' }}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  New Issue
                </button>
              </div>
            </div>

            {/* Search & Sort */}
            <div className="shrink-0 mt-3.5 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search issues or projects/chapters inside them..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#F26522] outline-none text-xs text-slate-800 placeholder:text-slate-400"
                />
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSortBy('newest')}
                  className={`px-2.5 py-1.5 rounded-md ${sortBy === 'newest' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`}
                >
                  Newest
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy('month')}
                  className={`px-2.5 py-1.5 rounded-md ${sortBy === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`}
                >
                  By Month
                </button>
              </div>
            </div>

            {/* Scrollable Collection */}
            <div className="flex-1 overflow-y-auto magazine-scroll mt-4 pr-1 pb-3 space-y-4">
              {/* Direct Chapter Search Hits (when searching) */}
              {q && matchingChapters.length > 0 && (
                <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-3 space-y-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#F26522]">
                    Matching Chapters ({matchingChapters.length})
                  </div>
                  <div className="space-y-1.5">
                    {matchingChapters.slice(0, 8).map((ch) => {
                      const parent = magazines.find((m) => m.id === ch.magazineId);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => parent && onOpenChapter(parent, ch.id)}
                          className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-orange-200/70 hover:border-[#F26522] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">{ch.title}</div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {parent ? `${parent.name} · ${parent.month} ${parent.year}` : ''} · {ch.author || ch.department}
                            </div>
                          </div>
                          <span
                            className="shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold text-white"
                            style={{ backgroundColor: getDepartmentColor(ch.department) }}
                          >
                            Open Ch
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Magazine Issue Cards */}
              {filteredMagazines.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                  <p className="text-xs font-semibold text-slate-700">No matching magazine issues found</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5">
                  {filteredMagazines.map((mag) => {
                    const chList = getChaptersForMag(mag.id);
                    const estPages = estimateIssuePageCount(mag, chList);
                    const isSelected = mag.id === selectedMagazineId;
                    const accent = mag.accentColor || '#F26522';

                    return (
                      <article
                        key={mag.id}
                        onClick={() => onSelectMagazine(mag.id)}
                        className={`rounded-xl bg-white border transition-all overflow-hidden flex flex-col sm:flex-row cursor-pointer ${
                          isSelected
                            ? 'border-[#F26522] shadow-md ring-1 ring-orange-200'
                            : 'border-slate-200 hover:border-slate-300 shadow-card'
                        }`}
                      >
                        {/* Portrait 3:4 Front Cover Thumbnail (no header) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenMagazine(mag);
                          }}
                          className="w-28 sm:w-[118px] shrink-0 aspect-[3/4] bg-[#0f172a] overflow-hidden relative block"
                          title={`Open ${mag.name} — ${formatIssueLabel(mag)}`}
                        >
                          <img
                            src={mag.frontCoverImage || DEFAULT_FRONT_COVER}
                            alt={`${mag.name} front cover`}
                            className="w-full h-full object-cover block"
                            style={{
                              objectPosition: `${mag.frontCoverFocalX ?? 50}% ${mag.frontCoverFocalY ?? 50}%`,
                            }}
                          />
                        </button>

                        {/* Issue Info & Actions */}
                        <div className="flex-1 p-3.5 flex flex-col justify-between min-w-0">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                style={{ backgroundColor: '#0E7C7B' }}
                              >
                                <Calendar className="w-2.5 h-2.5" />
                                {mag.month} Issue · {mag.year}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Updated {formatDateShort(mag.updatedAt || mag.createdAt)}
                              </span>
                            </div>

                            <h3
                              className="mt-1.5 font-bold text-base leading-snug truncate"
                              style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif", color: '#1F2A44' }}
                            >
                              {mag.name}
                            </h3>

                            <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 tabular-nums">
                              <span>{chList.length} Project{chList.length === 1 ? '' : 's'}</span>
                              <span className="text-slate-300">•</span>
                              <span>~{estPages} Pages</span>
                            </div>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenMagazine(mag);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-[11px] font-semibold shadow-xs"
                                style={{ backgroundColor: accent }}
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                Open Book
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAddProjectToIssue(mag.id);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" />
                                Add Project
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRenameIssue(mag);
                                }}
                                className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                                title="Rename / Issue Settings"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {magazines.length > 1 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteIssue(mag);
                                  }}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                  title="Delete issue"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

            </div>

            <div className="shrink-0 mt-1 pt-2 border-t border-slate-200/75 flex items-center justify-between text-[10px] text-slate-400">
              <span>Each imported project becomes a chapter inside its magazine issue</span>
              <span className="font-academic italic text-slate-500">Library · ii</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
