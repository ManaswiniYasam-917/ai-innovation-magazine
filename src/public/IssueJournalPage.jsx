import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Share2,
  X,
} from 'lucide-react';
import { CollegeHeaderBanner } from '../components/CollegeHeaderBanner';
import { COLLEGE_INFO } from '../data/college';
import { createDefaultLeadership, isLeadershipMemberFilled } from '../data/leadership';
import { DEFAULT_FRONT_COVER, formatDateShort, getDepartmentColor } from '../data/magazines';
import { generateQrSvg } from '../utils/qr';
import { buildMagazinePublicUrl, resolveBaseUrlForQr } from '../utils/publicUrl';

const BOOKMARKS_KEY = 'pub_issue_bookmarks_v1';

function extractSnippet(chapter) {
  if (chapter.abstract) return String(chapter.abstract).trim();
  if (Array.isArray(chapter.sections)) {
    for (const sec of chapter.sections) {
      for (const blk of sec.blocks || []) {
        if (blk.type === 'paragraph' && blk.text) return String(blk.text).trim();
      }
    }
  }
  if (Array.isArray(chapter.blocks)) {
    for (const blk of chapter.blocks) {
      if (blk.type === 'paragraph' && blk.text) return String(blk.text).trim();
    }
  }
  return '';
}

function extractFigures(chapter) {
  const figs = [];
  const collect = (blk) => {
    if (blk.type === 'figure' && blk.src) figs.push({ src: blk.src, caption: blk.caption || '' });
    if (blk.type === 'flowFigure' && Array.isArray(blk.steps)) {
      blk.steps.forEach((s) => {
        if (s.type === 'figure' && s.src) figs.push({ src: s.src, caption: s.caption || blk.caption || '' });
      });
    }
  };
  if (Array.isArray(chapter.sections)) {
    chapter.sections.forEach((s) => (s.blocks || []).forEach(collect));
  } else if (Array.isArray(chapter.blocks)) {
    chapter.blocks.forEach(collect);
  }
  return figs.slice(0, 4);
}

export function IssueJournalPage({
  magazine,
  chapters = [],
  allMagazines = [],
  settings = {},
  onBackToArchive,
  onOpenBook,
  onSelectIssue,
}) {
  const issueHeaderRef = useRef(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [coverLightbox, setCoverLightbox] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [expandedAbstracts, setExpandedAbstracts] = useState({});
  const [copiedId, setCopiedId] = useState('');
  const [qrSvg, setQrSvg] = useState('');
  const [bookmarks, setBookmarks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
    } catch {
      return [];
    }
  });

  const customLogoSrc = settings.customLogoSrc || '';
  const frontCoverSrc = magazine.frontCoverImage || DEFAULT_FRONT_COVER;
  const volLabel = `VOLUME ${magazine.volume || '1'} | ISSUE ${magazine.issueNumber || '1'} | ${String(magazine.month || 'JANUARY').toUpperCase()} ${magazine.year || ''}`;

  // Scroll listener for sticky mini-header
  useEffect(() => {
    const onScroll = () => {
      if (!issueHeaderRef.current) return;
      const rect = issueHeaderRef.current.getBoundingClientRect();
      setShowStickyBar(rect.bottom < 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Esc key closes cover lightbox
  useEffect(() => {
    if (!coverLightbox) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setCoverLightbox(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [coverLightbox]);

  // Resolve non-localhost public URL & generate crisp SVG QR code
  const publicBase = resolveBaseUrlForQr(settings);
  const issuePublicUrl = buildMagazinePublicUrl(publicBase, magazine, {
    mode: magazine.issuePageEnabled !== false ? 'issue' : 'read',
  });

  useEffect(() => {
    generateQrSvg(issuePublicUrl, { width: 160 }).then((svg) => svg && setQrSvg(svg));
  }, [issuePublicUrl]);

  const toggleBookmark = (chId) => {
    setBookmarks((prev) => {
      const next = prev.includes(chId) ? prev.filter((x) => x !== chId) : [...prev, chId];
      try {
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleCopyChapterLink = (chId) => {
    const url = buildMagazinePublicUrl(publicBase, magazine, { chapterId: chId });
    navigator.clipboard?.writeText(url);
    setCopiedId(chId);
    window.setTimeout(() => setCopiedId(''), 1800);
  };

  // Prev / Next issues
  const currentIdx = allMagazines.findIndex((m) => m.id === magazine.id);
  const prevIssue = currentIdx > 0 ? allMagazines[currentIdx - 1] : null;
  const nextIssue = currentIdx >= 0 && currentIdx < allMagazines.length - 1 ? allMagazines[currentIdx + 1] : null;

  // Leadership messages (only filled)
  const leadershipList = useMemo(() => {
    const raw =
      Array.isArray(magazine.leadership) && magazine.leadership.length > 0
        ? magazine.leadership
        : createDefaultLeadership(magazine.department || 'CSE-AIML');
    return raw.filter((m) => m.visible !== false && isLeadershipMemberFilled(m));
  }, [magazine.leadership, magazine.department]);

  // Group chapters by department (or single "Research Articles" group)
  const groupedSections = useMemo(() => {
    if (magazine.groupProjectsByDept === false) {
      return chapters.length ? [{ name: 'Research Articles', items: chapters }] : [];
    }
    const buckets = [];
    chapters.forEach((ch) => {
      const dept = ch.department || 'Research Articles';
      let b = buckets.find((x) => x.name === dept);
      if (!b) {
        b = { name: dept, items: [] };
        buckets.push(b);
      }
      b.items.push(ch);
    });
    return buckets;
  }, [chapters, magazine.groupProjectsByDept]);

  const departmentsCount = useMemo(
    () => new Set(chapters.map((c) => c.department).filter(Boolean)).size,
    [chapters]
  );

  const featuredProject = useMemo(
    () => chapters.find((c) => c.id === magazine.featuredProjectId) || null,
    [chapters, magazine.featuredProjectId]
  );

  const recentIssues = useMemo(
    () => allMagazines.filter((m) => m.id !== magazine.id).slice(0, 4),
    [allMagazines, magazine.id]
  );

  const jumpSections = [
    ...(leadershipList.length ? [{ id: 'sec-leadership', label: 'Leadership Messages' }] : []),
    ...(magazine.editorNote?.trim() ? [{ id: 'sec-editorial', label: "Editor's Note" }] : []),
    ...groupedSections.map((g, i) => ({ id: `sec-dept-${i}`, label: g.name })),
    ...(magazine.contributorsPage !== false && chapters.length ? [{ id: 'sec-contributors', label: 'Contributors' }] : []),
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Sticky Mini-Header after scrolling past Issue Block */}
      {showStickyBar && (
        <div className="fixed top-0 inset-x-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200 shadow-xs">
          <div className="max-w-[1100px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="font-bold text-base text-[#1F2A44] truncate"
                style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
              >
                {magazine.name}
              </span>
              <span className="hidden sm:inline text-xs font-bold uppercase tracking-wider text-[#0E7C7B]">
                {magazine.month} {magazine.year}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {jumpSections.length > 0 && (
                <select
                  aria-label="Jump to section"
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    document.getElementById(e.target.value)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-700"
                >
                  <option value="" disabled>Jump to section...</option>
                  {jumpSections.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => onOpenBook(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F26522] hover:bg-[#d85418] text-white text-xs font-bold"
              >
                <BookOpen className="w-3.5 h-3.5" /> Read the book
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top College Header + Slim Navigation Row */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-[1100px] mx-auto px-4 pt-2">
          <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
        </div>
        <nav aria-label="Issue Navigation" className="max-w-[1100px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
          <div className="flex items-center gap-5 text-[#1F2A44]">
            <span className="text-[#F26522] border-b-2 border-[#F26522] pb-0.5">Current Issue</span>
            <button type="button" onClick={onBackToArchive} className="hover:text-[#F26522] transition-colors">
              Archive
            </button>
            <a href="#issue-footer" className="hover:text-[#F26522] transition-colors">
              About
            </a>
          </div>
          <button
            type="button"
            onClick={() => onOpenBook(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F26522] hover:bg-[#d85418] text-white font-bold transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" /> Read the book
          </button>
        </nav>
      </header>

      {/* 1. ISSUE HEADER BLOCK */}
      <section ref={issueHeaderRef} className="bg-slate-50/70 border-b border-slate-200">
        <div className="max-w-[1100px] mx-auto px-4 py-8 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-6 items-start">
          {/* Left: Portrait Cover Thumbnail + View Cover */}
          <div className="flex flex-col items-center md:items-start">
            <div className="w-44 aspect-[3/4] rounded-lg overflow-hidden shadow-md border border-slate-200 bg-slate-900">
              <img
                src={frontCoverSrc}
                alt={`${magazine.name} cover`}
                draggable={false}
                className="w-full h-full object-cover"
                style={{ objectPosition: `${magazine.frontCoverFocalX ?? 50}% ${magazine.frontCoverFocalY ?? 50}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setCoverLightbox(true)}
              className="mt-2.5 w-44 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#F26522] text-xs font-bold text-[#1F2A44]"
            >
              <Eye className="w-3.5 h-3.5 text-[#0E7C7B]" /> View Cover
            </button>
          </div>

          {/* Right: Title, Volume/Issue Meta, Cover Caption, Prev/All/Next, Action Chips */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#0E7C7B]">
              {volLabel}
            </div>
            <h1
              className="mt-1.5 text-3xl sm:text-4xl font-bold text-[#1F2A44] leading-tight"
              style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
            >
              {magazine.name}
            </h1>

            {magazine.coverCaption && (
              <div className="mt-3 text-sm text-slate-700 leading-relaxed max-w-2xl">
                <p className={captionExpanded ? '' : 'line-clamp-3'}>{magazine.coverCaption}</p>
                {magazine.coverCaption.length > 160 && (
                  <button
                    type="button"
                    onClick={() => setCaptionExpanded((v) => !v)}
                    className="mt-1 text-xs font-bold text-[#F26522] hover:underline"
                  >
                    {captionExpanded ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500">
              <button
                type="button"
                disabled={!prevIssue}
                onClick={() => prevIssue && onSelectIssue?.(prevIssue.id)}
                className="inline-flex items-center gap-1 hover:text-[#F26522] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Previous issue
              </button>
              <button type="button" onClick={onBackToArchive} className="hover:text-[#F26522]">
                All issues
              </button>
              <button
                type="button"
                disabled={!nextIssue}
                onClick={() => nextIssue && onSelectIssue?.(nextIssue.id)}
                className="inline-flex items-center gap-1 hover:text-[#F26522] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next issue <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenBook(null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F26522] hover:bg-[#d85418] text-white text-xs font-bold shadow-xs"
              >
                <BookOpen className="w-4 h-4" /> Read the full magazine
              </button>
              <a
                href="#toc-contents"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#1F2A44] text-xs font-bold text-[#1F2A44]"
              >
                Table of contents
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2 & 3. 12-COLUMN JOURNAL GRID (Content ~1100px, Right Column 300px) */}
      <div id="toc-contents" className="max-w-[1100px] mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-10 items-start">
        {/* MAIN CONTENT COLUMN */}
        <main className="space-y-10 min-w-0">
          {/* LEADERSHIP MESSAGES */}
          {leadershipList.length > 0 && (
            <section id="sec-leadership">
              <div className="border-t-2 border-[#1F2A44] pt-2 mb-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1F2A44]">
                  Leadership Messages
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {leadershipList.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenBook(m.page === 2 ? '__leadership_2__' : '__leadership_1__')}
                    className="w-full text-left py-3 flex items-start gap-3 hover:bg-slate-50 px-2 -mx-2 rounded transition-colors cursor-pointer"
                  >
                    {m.photo && (
                      <img
                        src={m.photo}
                        alt={m.name}
                        className="w-11 h-14 rounded object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#F26522]">
                        {m.designation}
                      </div>
                      <div
                        className="font-bold text-base text-[#1F2A44] hover:underline"
                        style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
                      >
                        {m.name}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                        {m.sections?.[0]?.body || m.text || m.qualification}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* EDITOR'S NOTE */}
          {magazine.editorNote?.trim() && (
            <section id="sec-editorial">
              <div className="border-t-2 border-[#1F2A44] pt-2 mb-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1F2A44]">
                  Editorial
                </h2>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <h3
                  className="font-bold text-lg text-[#1F2A44]"
                  style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
                >
                  Editor&apos;s Note
                </h3>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {magazine.editorNote}
                </p>
                {magazine.editorSignatureName && (
                  <div className="mt-3 text-xs font-bold text-[#1F2A44]">
                    — {magazine.editorSignatureName}
                    {magazine.editorSignatureDesignation ? `, ${magazine.editorSignatureDesignation}` : ''}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* PROJECTS GROUPED BY DEPARTMENT */}
          {groupedSections.map((group, gIdx) => (
            <section key={group.name} id={`sec-dept-${gIdx}`}>
              <div className="border-t-2 border-[#1F2A44] pt-2 mb-4 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1F2A44]">
                  {group.name}
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  {group.items.length} article{group.items.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {group.items.map((ch) => {
                  const isOpen = Boolean(expandedAbstracts[ch.id]);
                  const snippet = extractSnippet(ch);
                  const figs = extractFigures(ch);
                  const related = chapters.filter(
                    (other) => other.id !== ch.id && other.department === ch.department
                  ).slice(0, 3);
                  const isBookmarked = bookmarks.includes(ch.id);

                  return (
                    <article
                      key={ch.id}
                      className="py-4 px-2 -mx-2 rounded hover:bg-slate-50/90 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenBook(ch.id)}
                            className="text-left font-bold text-lg text-[#1F2A44] hover:text-[#F26522] hover:underline leading-snug"
                            style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
                          >
                            {ch.title}
                          </button>
                          <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            {ch.author || 'Student Author'}
                            {ch.rollNo ? ` (${ch.rollNo})` : ''} ·{' '}
                            <span style={{ color: getDepartmentColor(ch.department) }}>
                              {ch.department || 'Research'}
                            </span>
                            {ch.updatedAt ? ` · ${formatDateShort(ch.updatedAt)}` : ''}
                          </div>
                          {snippet && (
                            <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                              {snippet}
                            </p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs font-semibold">
                            {snippet && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedAbstracts((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))
                                }
                                className="inline-flex items-center gap-1 text-[#0E7C7B] hover:underline"
                              >
                                Abstract {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenBook(ch.id)}
                              className="inline-flex items-center gap-1 text-[#F26522] hover:underline"
                              title="Read chapter in book"
                            >
                              <BookOpen className="w-3.5 h-3.5" /> Read chapter
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyChapterLink(ch.id)}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-[#1F2A44]"
                              title="Copy link"
                            >
                              <Share2 className="w-3.5 h-3.5 text-[#0E7C7B]" />
                              {copiedId === ch.id ? 'Copied' : 'Share'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleBookmark(ch.id)}
                              className={`inline-flex items-center gap-1 ${
                                isBookmarked ? 'text-[#F26522]' : 'text-slate-500 hover:text-[#1F2A44]'
                              }`}
                              title="Bookmark locally"
                            >
                              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : 'text-[#0E7C7B]'}`} />
                              {isBookmarked ? 'Saved' : 'Bookmark'}
                            </button>
                          </div>
                        </div>

                        {ch.id === magazine.featuredProjectId && ch.thumbnail && (
                          <img
                            src={ch.thumbnail}
                            alt={ch.title}
                            className="w-20 h-20 rounded-lg object-cover border border-slate-200 shrink-0 hidden sm:block"
                          />
                        )}
                      </div>

                      {/* Expandable Abstract Accordion + Figures + Related */}
                      {isOpen && (
                        <div className="mt-3 pl-3 border-l-2 border-[#0E7C7B] space-y-3 text-xs text-slate-700">
                          <p className="leading-relaxed whitespace-pre-line">{snippet}</p>
                          {figs.length > 0 && (
                            <div>
                              <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500 mb-1.5">
                                Figures
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {figs.map((f, fi) => (
                                  <img
                                    key={fi}
                                    src={f.src}
                                    alt={f.caption || `Figure ${fi + 1}`}
                                    className="h-16 w-24 object-contain rounded border border-slate-200 bg-white p-0.5"
                                  />
                                ))}
                              </div>
                            </div>
                          )}
                          {related.length > 0 && (
                            <div>
                              <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500 mb-1">
                                Related in {ch.department}
                              </div>
                              <ul className="space-y-0.5">
                                {related.map((r) => (
                                  <li key={r.id}>
                                    <button
                                      type="button"
                                      onClick={() => onOpenBook(r.id)}
                                      className="text-[#1F2A44] hover:text-[#F26522] hover:underline font-semibold"
                                    >
                                      → {r.title}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {/* CONTRIBUTORS */}
          {magazine.contributorsPage !== false && chapters.length > 0 && (
            <section id="sec-contributors">
              <div className="border-t-2 border-[#1F2A44] pt-2 mb-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1F2A44]">
                  Contributors
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {chapters.map((ch) => (
                  <div key={ch.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div className="font-bold text-sm text-[#1F2A44]">{ch.author || 'Student Researcher'}</div>
                    <div className="text-[11px] text-slate-500">
                      {ch.rollNo ? `${ch.rollNo} · ` : ''}{ch.department}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenBook(ch.id)}
                      className="mt-1 text-xs font-semibold text-[#F26522] hover:underline text-left"
                    >
                      {ch.title}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>

        {/* 3. RIGHT STICKY COLUMN (300px) */}
        <aside className="space-y-5 lg:sticky lg:top-16">
          {/* This Issue Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#1F2A44] border-b border-slate-200 pb-2">
              This Issue
            </h3>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Projects</dt>
                <dd className="font-bold text-[#1F2A44]">{chapters.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Departments</dt>
                <dd className="font-bold text-[#1F2A44]">{departmentsCount || 1}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Published</dt>
                <dd className="font-bold text-[#1F2A44]">{magazine.month} {magazine.year}</dd>
              </div>
            </dl>
            {qrSvg && (
              <div className="pt-2 border-t border-slate-200 flex flex-col items-center text-center">
                <div
                  className="w-28 h-28 rounded border border-slate-200 bg-white p-1 [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
                <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Scan to open issue
                </span>
                <span className="mt-0.5 text-[9px] text-slate-400 break-all leading-tight">
                  {issuePublicUrl}
                </span>
              </div>
            )}
          </div>

          {/* Featured Project Card */}
          {featuredProject && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-xs">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F26522]">
                Featured Project
              </div>
              {featuredProject.thumbnail && (
                <img
                  src={featuredProject.thumbnail}
                  alt={featuredProject.title}
                  className="w-full h-32 object-cover rounded-lg border border-slate-200"
                />
              )}
              <div
                className="font-bold text-sm text-[#1F2A44] leading-snug"
                style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
              >
                {featuredProject.title}
              </div>
              <button
                type="button"
                onClick={() => onOpenBook(featuredProject.id)}
                className="w-full py-1.5 rounded-lg bg-[#1F2A44] hover:bg-slate-800 text-white text-xs font-bold"
              >
                Read Featured Project
              </button>
            </div>
          )}

          {/* Call-to-Action Card (hidden if empty) */}
          {(magazine.ctaTitle || magazine.ctaText) && (
            <div className="rounded-xl p-4 text-white space-y-2" style={{ backgroundColor: '#1F2A44' }}>
              {magazine.ctaTitle && (
                <div className="font-bold text-sm" style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
                  {magazine.ctaTitle}
                </div>
              )}
              {magazine.ctaText && <p className="text-xs text-slate-200 leading-relaxed">{magazine.ctaText}</p>}
              {magazine.ctaLink && (
                <a
                  href={magazine.ctaLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-orange-300 hover:underline pt-1"
                >
                  Learn more <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Optional Short From the Editor Card */}
          {magazine.editorNote?.trim() && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0E7C7B]">
                From the Editor
              </div>
              <p className="text-xs text-slate-600 line-clamp-4 leading-relaxed">{magazine.editorNote}</p>
            </div>
          )}
        </aside>
      </div>

      {/* 4. BOTTOM OF THE PAGE: Recent Issues, Prev/Next Pair & College Footer */}
      {recentIssues.length > 0 && (
        <section className="border-t border-slate-200 bg-slate-50 py-8">
          <div className="max-w-[1100px] mx-auto px-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#1F2A44]">
                Recent Issues
              </h2>
              <button
                type="button"
                onClick={onBackToArchive}
                className="text-xs font-bold text-[#F26522] hover:underline"
              >
                View archive →
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {recentIssues.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectIssue?.(m.id)}
                  className="text-left group rounded-xl bg-white border border-slate-200 overflow-hidden hover:shadow-md transition-shadow"
                >
                  <div className="aspect-[3/4] bg-slate-900 overflow-hidden">
                    <img
                      src={m.frontCoverImage || DEFAULT_FRONT_COVER}
                      alt={m.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                    />
                  </div>
                  <div className="p-2.5">
                    <div className="text-[10px] font-bold uppercase text-[#0E7C7B]">{m.month} {m.year}</div>
                    <div className="font-bold text-xs text-[#1F2A44] truncate">{m.name}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer id="issue-footer" className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-[1100px] mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <div>
            <div className="font-bold text-[#1F2A44]">{COLLEGE_INFO.name}</div>
            <div>{COLLEGE_INFO.addressLine1}, {COLLEGE_INFO.addressLine2}</div>
            <a href={COLLEGE_INFO.websiteUrl} target="_blank" rel="noreferrer" className="text-blue-700 underline">
              {COLLEGE_INFO.website}
            </a>
          </div>
          <div className="flex items-center gap-4 font-bold">
            <button
              type="button"
              disabled={!prevIssue}
              onClick={() => prevIssue && onSelectIssue?.(prevIssue.id)}
              className="hover:text-[#F26522] disabled:opacity-40"
            >
              ← Previous issue
            </button>
            <button
              type="button"
              disabled={!nextIssue}
              onClick={() => nextIssue && onSelectIssue?.(nextIssue.id)}
              className="hover:text-[#F26522] disabled:opacity-40"
            >
              Next issue →
            </button>
          </div>
        </div>
      </footer>

      {/* Cover Lightbox (X or Esc to close) */}
      {coverLightbox && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-6"
          onClick={() => setCoverLightbox(false)}
        >
          <button
            type="button"
            onClick={() => setCoverLightbox(false)}
            aria-label="Close cover"
            className="fixed top-5 right-5 w-11 h-11 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={frontCoverSrc}
              alt={`${magazine.name} large cover`}
              className="w-full max-h-[82vh] object-contain rounded-lg shadow-2xl"
            />
            <div className="text-white space-y-2">
              <div className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
                {volLabel}
              </div>
              <h2 className="text-2xl font-bold" style={{ fontFamily: "Cambria, Georgia, serif" }}>
                {magazine.name}
              </h2>
              {magazine.coverCaption && (
                <p className="text-sm text-slate-200 leading-relaxed">{magazine.coverCaption}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
