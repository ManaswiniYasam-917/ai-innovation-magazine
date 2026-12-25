import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, List } from 'lucide-react';
import { OverlayCollegeHeader } from '../components/CollegeHeaderBanner';
import { PublicBookReader } from './PublicBookReader';
import { IssueJournalPage } from './IssueJournalPage';
import { slugifyMagazine } from '../utils/publicUrl';

const API_BASE = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

function parsePublicRoute() {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
  const path = rawHash.startsWith('/m/') ? rawHash : window.location.pathname;
  const mChapter = path.match(/\/m\/([^/]+)\/c\/([^/]+)\/?$/);
  if (mChapter) {
    return { type: 'read', slugOrId: decodeURIComponent(mChapter[1]), chapterId: decodeURIComponent(mChapter[2]) };
  }
  const mRead = path.match(/\/m\/([^/]+)\/read\/?$/);
  if (mRead) {
    return { type: 'read', slugOrId: decodeURIComponent(mRead[1]), chapterId: null };
  }
  const mIssue = path.match(/\/m\/([^/]+)\/?$/);
  if (mIssue) {
    return { type: 'issue', slugOrId: decodeURIComponent(mIssue[1]) };
  }
  return null;
}

export function PublicApp() {
  const [magazines, setMagazines] = useState([]);
  const [staticDetails, setStaticDetails] = useState(null);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeBook, setActiveBook] = useState(null); // { magazine, chapters, isPreview, initialChapterId }
  const [activeIssue, setActiveIssue] = useState(null); // { magazine, chapters }
  const [unavailableMsg, setUnavailableMsg] = useState('');
  const [updatedToast, setUpdatedToast] = useState(false);

  const loadList = useCallback(async () => {
    try {
      const [mRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/public/magazines`, { cache: 'no-cache' }),
        fetch(`${API_BASE}/api/public/settings`, { cache: 'no-cache' }),
      ]);
      if (mRes.ok) {
        const data = await mRes.json();
        setMagazines(Array.isArray(data.magazines) ? data.magazines : []);
        if (sRes.ok) setSettings(await sRes.json());
        return null;
      }
    } catch {
      // Backend unreachable (e.g. static GitHub Pages) — fall back to ./data/published.json
    }
    try {
      const snapRes = await fetch('./data/published.json', { cache: 'no-cache' });
      if (snapRes.ok) {
        const snap = await snapRes.json();
        setMagazines(Array.isArray(snap.magazines) ? snap.magazines : []);
        setSettings(snap.settings || {});
        setStaticDetails(snap.details || {});
        return snap.details || {};
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
    return null;
  }, []);

  const openBookById = useCallback(async (idOrSlug, previewToken = '', initialChapterId = null, pushUrl = false, fallbackDetails = null) => {
    let data = null;
    try {
      const qs = previewToken ? `?preview=${encodeURIComponent(previewToken)}` : '';
      const res = await fetch(`${API_BASE}/api/public/magazines/${encodeURIComponent(idOrSlug)}${qs}`, {
        cache: 'no-cache',
      });
      if (res.ok) data = await res.json();
    } catch {
      // static fallback below
    }
    if (!data && !previewToken) {
      const map = fallbackDetails || staticDetails;
      if (map && map[idOrSlug]) data = map[idOrSlug];
    }
    if (!data) {
      setUnavailableMsg('This magazine is not available or has not been published yet.');
      return null;
    }
    setUnavailableMsg('');
    setActiveBook({
      magazine: data.magazine,
      chapters: data.chapters || [],
      isPreview: Boolean(data.isPreview),
      previewToken,
      initialChapterId,
    });
    if (pushUrl && !previewToken && typeof window !== 'undefined') {
      const slug = slugifyMagazine(data.magazine);
      const nextHash = initialChapterId
        ? `#/m/${encodeURIComponent(slug)}/c/${encodeURIComponent(initialChapterId)}`
        : `#/m/${encodeURIComponent(slug)}/read`;
      window.location.hash = nextHash;
    }
    return data;
  }, [staticDetails]);

  const openIssuePageById = useCallback(async (idOrSlug, pushUrl = true, fallbackDetails = null) => {
    let data = null;
    try {
      const res = await fetch(`${API_BASE}/api/public/magazines/${encodeURIComponent(idOrSlug)}`, {
        cache: 'no-cache',
      });
      if (res.ok) data = await res.json();
    } catch {
      // static fallback below
    }
    if (!data) {
      const map = fallbackDetails || staticDetails;
      if (map && map[idOrSlug]) data = map[idOrSlug];
    }
    if (!data) {
      setUnavailableMsg('This magazine is not available or has not been published yet.');
      return null;
    }
    setUnavailableMsg('');
    setActiveIssue({
      magazine: data.magazine,
      chapters: data.chapters || [],
    });
    if (pushUrl && typeof window !== 'undefined') {
      const slug = slugifyMagazine(data.magazine);
      window.location.hash = `#/m/${encodeURIComponent(slug)}`;
    }
    return data;
  }, [staticDetails]);

  useEffect(() => {
    loadList().then((fallbackDetails) => {
      const route = parsePublicRoute();
      if (route) {
        if (route.type === 'issue') openIssuePageById(route.slugOrId, false, fallbackDetails);
        else openBookById(route.slugOrId, '', route.chapterId, false, fallbackDetails);
        return;
      }
      // Support preview / legacy query deep links: ?issue=...&preview=...&view=issue&chapter=...
      try {
        const params = new URLSearchParams(window.location.search);
        const qIssue = params.get('issue');
        const qPreview = params.get('preview') || '';
        const qView = params.get('view');
        const qChapter = params.get('chapter');
        if (qIssue) {
          if (qView === 'issue') openIssuePageById(qIssue, false, fallbackDetails);
          else openBookById(qIssue, qPreview, qChapter || null, false, fallbackDetails);
        }
      } catch {
        // ignore invalid params
      }
    });
  }, [loadList, openBookById, openIssuePageById]);

  // Live updates via Server-Sent Events (no manual reload needed)
  useEffect(() => {
    let es = null;
    try {
      es = new EventSource(`${API_BASE}/api/public/events`);
      es.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload.type === 'magazine_updated' || payload.type === 'settings_updated') {
            loadList();
            if (activeBook && (!payload.magazineId || payload.magazineId === activeBook.magazine.id)) {
              openBookById(activeBook.magazine.id, activeBook.previewToken, activeBook.initialChapterId).then(() => {
                setUpdatedToast(true);
                window.setTimeout(() => setUpdatedToast(false), 2000);
              });
            }
            if (activeIssue && (!payload.magazineId || payload.magazineId === activeIssue.magazine.id)) {
              openIssuePageById(activeIssue.magazine.id);
            }
          }
        } catch {
          // ignore malformed SSE
        }
      };
    } catch {
      // fallback polling handles environments without SSE
    }

    // Fallback polling every 20s for active magazine version
    const pollId = window.setInterval(async () => {
      if (!activeBook || activeBook.isPreview) return;
      try {
        const r = await fetch(
          `${API_BASE}/api/public/magazines/${encodeURIComponent(activeBook.magazine.id)}/version`,
          { cache: 'no-cache' }
        );
        if (r.ok) {
          const v = await r.json();
          if (v.contentHash && v.contentHash !== activeBook.magazine.contentHash) {
            await openBookById(activeBook.magazine.id, '');
            setUpdatedToast(true);
            window.setTimeout(() => setUpdatedToast(false), 2000);
          }
        }
      } catch {
        // ignore poll failure
      }
    }, 20000);

    return () => {
      es?.close();
      window.clearInterval(pollId);
    };
  }, [activeBook, activeIssue, loadList, openBookById, openIssuePageById]);

  const handleOpenBook = (mag, initialChapterId = null) => {
    try {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
        Promise.resolve(req.call(el)).catch(() => {});
      }
    } catch {
      // ignore fullscreen block on mobile Safari / Chrome
    }
    openBookById(mag.slug || mag.id, '', initialChapterId, true);
  };

  if (unavailableMsg && !activeBook && !activeIssue) {
    return (
      <div className="min-h-screen bg-[#E3E9F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-lg space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-orange-50 text-[#F26522] flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1
            className="text-2xl font-bold text-[#1F2A44]"
            style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
          >
            This magazine is not available
          </h1>
          <p className="text-sm text-slate-600">{unavailableMsg}</p>
          <button
            type="button"
            onClick={() => {
              setUnavailableMsg('');
              window.history.pushState({}, '', '/');
              loadList();
            }}
            className="px-5 py-2.5 rounded-xl bg-[#F26522] hover:bg-[#d85418] text-white font-bold text-sm"
          >
            Go to Magazine Collection
          </button>
        </div>
      </div>
    );
  }

  if (activeBook) {
    return (
      <PublicBookReader
        magazine={activeBook.magazine}
        chapters={activeBook.chapters}
        settings={settings}
        isPreview={activeBook.isPreview}
        initialChapterId={activeBook.initialChapterId}
        updatedToast={updatedToast}
        onClose={() => {
          setActiveBook(null);
          if (activeIssue && typeof window !== 'undefined') {
            const slug = slugifyMagazine(activeIssue.magazine);
            window.history.pushState({}, '', `/m/${encodeURIComponent(slug)}`);
          } else if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
          }
          loadList();
        }}
      />
    );
  }

  if (activeIssue) {
    return (
      <IssueJournalPage
        magazine={activeIssue.magazine}
        chapters={activeIssue.chapters}
        allMagazines={magazines}
        settings={settings}
        onBackToArchive={() => {
          setActiveIssue(null);
          if (typeof window !== 'undefined') window.history.pushState({}, '', '/');
        }}
        onSelectIssue={(id) => openIssuePageById(id, true)}
        onOpenBook={(chapterId) => handleOpenBook(activeIssue.magazine, chapterId)}
      />
    );
  }

  const leftPanelImg = settings.homeLeftImage || '/images/static-cover-image.jpg';
  const customLogoSrc = settings.customLogoSrc || '';

  return (
    <div className="min-h-screen w-full bg-[#E3E9F2] grid grid-cols-1 lg:grid-cols-[46%_54%]">
      {/* LEFT SIDE: Full-bleed Image edge-to-edge with transparent College Template drawn directly on top */}
      <aside className="relative bg-slate-900 border-r border-slate-200 min-h-[460px] lg:h-screen lg:sticky lg:top-0 overflow-hidden">
        <img
          src={leftPanelImg}
          alt="AI Innovation Showcase"
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover object-top block"
        />
        <OverlayCollegeHeader customLogoSrc={customLogoSrc} />
      </aside>

      {/* RIGHT SIDE: Published Magazine Collection — Clean Full-Width Grid (no wasted space) */}
      <main className="p-5 sm:p-7 lg:p-8 overflow-y-auto">
        <div className="w-full">
          <div className="mb-5 flex items-end justify-between gap-4 border-b border-slate-300/70 pb-3">
            <div>
              <h1
                className="text-2xl sm:text-3xl font-bold text-[#1F2A44] tracking-tight"
                style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
              >
                Magazine Collection
              </h1>
              <div className="mt-1.5 h-1 w-16 rounded-full bg-[#F26522]" />
            </div>
            {!loading && magazines.length > 0 && (
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {magazines.length} Published Issue{magazines.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {loading ? (
            <div className="py-16 text-center text-slate-500 text-sm">Loading published magazines...</div>
          ) : magazines.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-slate-500 text-sm shadow-xs">
              No published magazines are available right now.
            </div>
          ) : (
            <div className="w-full overflow-x-auto bg-white border border-slate-300 shadow-sm">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-[#1F2A44] text-white text-xs font-bold uppercase tracking-wider">
                    <th className="border border-slate-400/50 px-3 py-2.5 w-14 text-center">#</th>
                    <th className="border border-slate-400/50 px-3 py-2.5 w-20 text-center">Cover</th>
                    <th className="border border-slate-400/50 px-4 py-2.5">Magazine Name</th>
                    <th className="border border-slate-400/50 px-4 py-2.5 w-40">Issue (Month / Year)</th>
                    <th className="border border-slate-400/50 px-4 py-2.5 w-28 text-center">Projects</th>
                    <th className="border border-slate-400/50 px-4 py-2.5 w-40 text-center">Issue</th>
                  </tr>
                </thead>
                <tbody>
                  {magazines.map((mag, idx) => (
                    <tr
                      key={mag.id}
                      className={`transition-colors hover:bg-orange-50/60 ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/80'
                      }`}
                    >
                      <td className="border border-slate-300 px-3 py-2.5 text-center text-xs font-bold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => (mag.issuePageEnabled ? openIssuePageById(mag.id) : handleOpenBook(mag))}
                          className="mx-auto block w-12 h-16 overflow-hidden border border-slate-300 bg-slate-900 cursor-pointer"
                        >
                          <img
                            src={mag.frontCoverImage || '/images/robot-cover-photo.jpg'}
                            alt={mag.name}
                            draggable={false}
                            className="w-full h-full object-cover"
                            style={{
                              objectPosition: `${mag.frontCoverFocalX ?? 50}% ${mag.frontCoverFocalY ?? 50}%`,
                            }}
                          />
                        </button>
                      </td>
                      <td className="border border-slate-300 px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => (mag.issuePageEnabled ? openIssuePageById(mag.id) : handleOpenBook(mag))}
                          className="text-left font-bold text-base sm:text-lg text-[#1F2A44] hover:text-[#F26522] transition-colors cursor-pointer"
                          style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
                        >
                          {mag.name}
                        </button>
                      </td>
                      <td className="border border-slate-300 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0E7C7B]">
                        {mag.month} {mag.year}
                      </td>
                      <td className="border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-700 tabular-nums">
                        {mag.projectCount}
                      </td>
                      <td className="border border-slate-300 px-3 py-2.5 text-center">
                        {mag.issuePageEnabled ? (
                          <button
                            type="button"
                            onClick={() => openIssuePageById(mag.id)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F26522] hover:bg-[#d85418] text-white font-bold text-xs px-3 py-2 transition-colors cursor-pointer"
                          >
                            <List className="w-3.5 h-3.5" />
                            {mag.issueButtonLabel || 'View Issue'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenBook(mag)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F26522] hover:bg-[#d85418] text-white font-bold text-xs px-3 py-2 transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            Read Book
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default PublicApp;
