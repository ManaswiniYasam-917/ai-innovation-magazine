import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PageFlip } from 'page-flip';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Keyboard,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Pencil,
  Play,
  Presentation,
  Printer,
  ScrollText,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CollegeHeaderBanner } from './CollegeHeaderBanner';
import { ChaptersDrawer } from './ChaptersDrawer';
import { IssueSettingsModal } from './IssueSettingsModal';
import { FigureLightbox } from './FigureLightbox';
import { ShortcutsModal, GoToPageModal } from './ReaderModals';
import { InlineEditToolbar } from './InlineEditToolbar';
import { ChapterHistoryModal } from './ChapterHistoryModal';
import { FigureCropModal } from './FigureCropModal';
import {
  ISSUE_FOOTER_GAP,
  ISSUE_HEADER_GAP,
  ISSUE_PAD_BOTTOM,
  ISSUE_PAD_X,
  ISSUE_PAGE_H,
  ISSUE_PAGE_W,
  buildIssueBookPages,
} from './IssueBookPages';
import { buildContentBlocks, preloadBlockImageMetrics } from '../utils/paginator';
import { invalidateChapterCache, paginateMagazineIssue } from '../utils/issuePaginator';
import { generateQrDataUrl } from '../utils/qr';
import { playPageTurnSound, unlockPageTurnAudio } from '../utils/sound';
import { fileToDataUrl } from '../utils/docParser';
import { enhanceImageAsset } from '../utils/imageEnhancer';
import { createDefaultLeadership } from '../data/leadership';
import { loadDefaultLeadership, saveDefaultLeadership } from '../utils/storage';
import { COLLEGE_INFO } from '../data/college';
import { CollegeLogo } from './CollegeLogo';

const SETTINGS_KEY = 'magazine_reader_settings_v1';
const INTRO_SESSION_KEY = 'magazine_intro_seen_v1';
const SINGLE_PAGE_BREAKPOINT = 900;

function loadReaderSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      openInFullscreen: raw.openInFullscreen !== false,
      darkBackdrop: Boolean(raw.darkBackdrop),
      columns: raw.columns === 2 ? 2 : 1,
      soundEnabled: Boolean(raw.soundEnabled),
      showAtAGlance: raw.showAtAGlance !== false,
      showPullQuotes: raw.showPullQuotes !== false,
      showChapterTabs: raw.showChapterTabs !== false,
      showContributorsPage: raw.showContributorsPage !== false,
      showEditorsNote: raw.showEditorsNote !== false,
      enableIntro: raw.enableIntro !== false,
      enableCoverTilt: raw.enableCoverTilt !== false,
      enableCoverSweep: raw.enableCoverSweep !== false,
      enableThumbStrip: raw.enableThumbStrip !== false,
    };
  } catch {
    return {
      openInFullscreen: true,
      darkBackdrop: false,
      columns: 1,
      soundEnabled: false,
      showAtAGlance: true,
      showPullQuotes: true,
      showChapterTabs: true,
      showContributorsPage: true,
      showEditorsNote: true,
      enableIntro: true,
      enableCoverTilt: true,
      enableCoverSweep: true,
      enableThumbStrip: true,
    };
  }
}

export function IssueFlipbookReader({
  magazine,
  chapters,
  initialChapterId = null,
  customLogoSrc,
  onClose,
  onSaveMagazine,
  onReorderChapters,
  onUpdateChapter,
  onReplaceChapterDoc,
  onToggleChapterHidden,
  onDeleteChapter,
  onOpenImportModal,
}) {
  const readerRootRef = useRef(null);
  const bookContainerRef = useRef(null);
  const pageFlipRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const scrollPageRefs = useRef([]);
  const headerMeasureRef = useRef(null);
  const footerMeasureRef = useRef(null);
  const hideChromeTimerRef = useRef(null);

  const [settings, setSettings] = useState(loadReaderSettings);
  const [viewMode, setViewMode] = useState('flip');
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(
    () => Boolean(typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement))
  );
  const [presentationMode, setPresentationMode] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => loadReaderSettings().soundEnabled);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showIntro, setShowIntro] = useState(() => {
    try {
      const s = loadReaderSettings();
      if (!s.enableIntro) return false;
      return !sessionStorage.getItem(INTRO_SESSION_KEY);
    } catch {
      return false;
    }
  });
  const [coverTilt, setCoverTilt] = useState({ rx: 0, ry: 0 });
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showThumbStrip, setShowThumbStrip] = useState(false);

  const [showChaptersDrawer, setShowChaptersDrawer] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showZoomPopover, setShowZoomPopover] = useState(false);
  const [showIssueSettingsModal, setShowIssueSettingsModal] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showGoTo, setShowGoTo] = useState(false);
  const [lightboxFigure, setLightboxFigure] = useState(null);
  const [printJob, setPrintJob] = useState(null);
  const [barHover, setBarHover] = useState(null); // { pct, label }

  // WYSIWYG Edit Mode state
  const [editMode, setEditMode] = useState(false);
  const [selectedFigId, setSelectedFigId] = useState(null);
  const [saveStatus, setSaveStatus] = useState('Saved');
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [cropJob, setCropJob] = useState(null); // { kind: 'figure'|'leadership', chapterId, blockIdx, member, src, aspect }
  const [savedDefaultToast, setSavedDefaultToast] = useState(false);
  const autosaveTimerRef = useRef(null);

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [shareScope, setShareScope] = useState('issue');
  const [sharePassword, setSharePassword] = useState('');
  const [shareExpiry, setShareExpiry] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [pdfScope, setPdfScope] = useState('issue');
  const [pdfLayout, setPdfLayout] = useState('single');

  const [stageSize, setStageSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1600,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const [imageMetrics, setImageMetrics] = useState({});
  const [fontVersion, setFontVersion] = useState(0);
  const [issueLayout, setIssueLayout] = useState({
    visibleChapters: [],
    chapterEntries: [],
    flatContentPages: [],
    tocPageCount: 1,
    hasEditorNote: false,
    chapterStartPageNum: 4,
    tocRowsPerPage: 9,
  });

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (!showIntro) return undefined;
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    const t = window.setTimeout(() => setShowIntro(false), 1500);
    return () => window.clearTimeout(t);
  }, [showIntro]);

  const updateSetting = (patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Lock body scroll bars while reader is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Track real browser fullscreen state
  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) await exit.call(document);
      } else {
        const el = document.documentElement;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (req) await req.call(el);
      }
    } catch {
      // non-fatal
    }
  }, []);

  const handleClose = useCallback(() => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document).catch(() => {});
      }
    } catch {
      // ignore
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => active && setFontVersion((v) => v + 1));
    }
    return () => {
      active = false;
    };
  }, []);

  // Measure viewport reliably via ResizeObserver
  useEffect(() => {
    const updateSize = () => {
      const el = readerRootRef.current;
      if (el) setStageSize({ w: el.clientWidth, h: el.clientHeight });
      else setStageSize({ w: window.innerWidth, h: window.innerHeight });
    };
    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (ro && readerRootRef.current) ro.observe(readerRootRef.current);
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [isFullscreen, presentationMode]);

  // Auto-hide ALL floating buttons after 3 seconds of no mouse movement (disabled in Edit Mode)
  const wakeChrome = useCallback(() => {
    setChromeVisible(true);
    window.clearTimeout(hideChromeTimerRef.current);
    if (!editMode && !showChaptersDrawer && !showSettingsMenu && !showZoomPopover && !showShare && !showPdfModal) {
      hideChromeTimerRef.current = window.setTimeout(() => {
        setChromeVisible(false);
      }, 3000);
    }
  }, [editMode, showChaptersDrawer, showSettingsMenu, showZoomPopover, showShare, showPdfModal]);

  useEffect(() => {
    wakeChrome();
    return () => window.clearTimeout(hideChromeTimerRef.current);
  }, [wakeChrome]);

  // Preload image natural aspect ratios across all chapters
  useEffect(() => {
    let active = true;
    const pseudoBlocks = [];
    chapters.forEach((ch) => {
      if (ch.coverLogo) pseudoBlocks.push({ type: 'figure', src: ch.coverLogo });
      if (ch.thumbnail && ch.thumbnail !== ch.coverLogo) pseudoBlocks.push({ type: 'figure', src: ch.thumbnail });
      if (ch.architectureImage) pseudoBlocks.push({ type: 'figure', src: ch.architectureImage });
      (ch.resultImages || []).forEach((src) => pseudoBlocks.push({ type: 'figure', src }));
      (ch.blocks || []).forEach((b) => {
        if (b.type === 'figure' && b.src) pseudoBlocks.push({ type: 'figure', src: b.src });
      });
    });
    preloadBlockImageMetrics(pseudoBlocks).then((m) => active && setImageMetrics(m));
    return () => {
      active = false;
    };
  }, [chapters]);

  // ========== EXACT REFERENCE GEOMETRY (measured on 1600×900) ==========
  // Desktop: bookHeight = 0.902 * vh, pageWidth = bookHeight * 0.76, bookWidth = 2 * pageWidth
  //          capped at 0.775 * vw (~11.25% side gaps!), topGap = 0.022 * vh, ~8% bottom strip!
  // Mobile (<900px): single page, pageHeight = 0.86 * vh, >=4% side gaps
  const isSinglePage = stageSize.w < SINGLE_PAGE_BREAKPOINT;
  let bookHeight;
  let pageWidthPx;
  let bookWidthPx;
  let topGapPx;

  if (isSinglePage) {
    bookHeight = Math.round(0.86 * stageSize.h);
    pageWidthPx = Math.round(bookHeight * 0.76);
    if (pageWidthPx > 0.92 * stageSize.w) {
      pageWidthPx = Math.round(0.92 * stageSize.w);
      bookHeight = Math.round(pageWidthPx / 0.76);
    }
    bookWidthPx = pageWidthPx;
    topGapPx = Math.round(0.022 * stageSize.h);
  } else {
    bookHeight = 0.902 * stageSize.h;
    pageWidthPx = bookHeight * 0.76;
    bookWidthPx = 2 * pageWidthPx;
    if (bookWidthPx > 0.775 * stageSize.w) {
      bookWidthPx = 0.775 * stageSize.w;
      pageWidthPx = bookWidthPx / 2;
      bookHeight = pageWidthPx / 0.76;
    }
    bookHeight = Math.round(bookHeight);
    pageWidthPx = Math.round(pageWidthPx);
    bookWidthPx = pageWidthPx * 2;
    topGapPx = Math.round(0.022 * stageSize.h);
  }

  const displayScale = Number(((pageWidthPx / ISSUE_PAGE_W) * zoom).toFixed(4));
  const displayPageW = Math.round(ISSUE_PAGE_W * displayScale);
  const displayPageH = Math.round(ISSUE_PAGE_H * displayScale);

  // Per-chapter cached continuous-flow pagination tuned for 620×812 reference page
  useLayoutEffect(() => {
    const headerH = headerMeasureRef.current?.getBoundingClientRect().height || 86;
    const footerH = footerMeasureRef.current?.getBoundingClientRect().height || 24;
    const contentWidth = ISSUE_PAGE_W - ISSUE_PAD_X * 2;
    const maxHeight = Math.max(
      240,
      Math.floor(ISSUE_PAGE_H - 2 - ISSUE_PAD_BOTTOM - 11 - headerH - ISSUE_HEADER_GAP - footerH - ISSUE_FOOTER_GAP - 10)
    );

    const next = paginateMagazineIssue(magazine, chapters, {
      contentWidth,
      maxHeight,
      imageMetrics,
      showAtAGlance: settings.showAtAGlance,
      showPullQuotes: settings.showPullQuotes,
      showEditorsNote: settings.showEditorsNote,
    });
    setIssueLayout(next);
  }, [
    magazine,
    chapters,
    imageMetrics,
    fontVersion,
    settings.columns,
    settings.showAtAGlance,
    settings.showPullQuotes,
    settings.showEditorsNote,
  ]);

  const chapterStartMap = useMemo(() => {
    const map = {};
    issueLayout.chapterEntries.forEach(({ chapter, startPage }) => {
      map[chapter.id] = startPage;
    });
    return map;
  }, [issueLayout.chapterEntries]);

  const jumpToPage = useCallback(
    (idx) => {
      const clamped = Math.max(0, idx);
      setCurrentPage(clamped);
      if (viewMode === 'flip') {
        pageFlipRef.current?.turnToPage(clamped);
      } else {
        scrollPageRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [viewMode]
  );

  // ==================== WYSIWYG INLINE CHAPTER EDITING + AUTOSAVE + HISTORY ====================
  const ensureEditableChapter = useCallback(
    (ch) => {
      if (!ch) return null;
      const blocks =
        Array.isArray(ch.blocks) && ch.blocks.length > 0
          ? ch.blocks
          : buildContentBlocks(ch, imageMetrics).map((b, i) => ({
              ...b,
              id: b.id || `blk-${ch.id}-${i}`,
            }));
      const originalSnapshot = ch.originalSnapshot || {
        title: ch.title,
        author: ch.author,
        guide: ch.guide,
        department: ch.department,
        abstract: ch.abstract,
        introduction: ch.introduction,
        architecture: ch.architecture,
        algorithm: ch.algorithm,
        results: ch.results,
        applications: ch.applications,
        conclusion: ch.conclusion,
        references: ch.references,
        coverLogo: ch.coverLogo,
        architectureImage: ch.architectureImage,
        resultImages: ch.resultImages,
        blocks,
      };
      return { ...ch, blocks, originalSnapshot };
    },
    [imageMetrics]
  );

  const commitChapterMutation = useCallback(
    (chapterId, mutator, summaryLabel = 'Edited content', recordUndo = true) => {
      const raw = chapters.find((c) => c.id === chapterId);
      if (!raw) return;
      const prepared = ensureEditableChapter(raw);
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-29), prepared]);
        setRedoStack([]);
      }
      const nextChapter = {
        ...mutator(prepared),
        updatedAt: Date.now(),
      };
      // Keep chapter abstract synced for search/summaries
      const firstPara = (nextChapter.blocks || []).find((b) => b.type === 'paragraph' && b.text);
      if (firstPara && !nextChapter.abstract) {
        nextChapter.abstract = firstPara.text;
      }

      // Append version history (max 30)
      const prevVersions = Array.isArray(nextChapter.versions) ? nextChapter.versions : [];
      const versionEntry = {
        id: `ver-${Date.now()}`,
        savedAt: Date.now(),
        summary: summaryLabel,
        title: nextChapter.title,
        author: nextChapter.author,
        department: nextChapter.department,
        blocks: nextChapter.blocks,
      };
      nextChapter.versions = [versionEntry, ...prevVersions].slice(0, 30);

      invalidateChapterCache(chapterId);
      setSaveStatus('Saving…');
      window.clearTimeout(autosaveTimerRef.current);
      // Immediate state update + 2s debounced save indicator
      onUpdateChapter(nextChapter);
      autosaveTimerRef.current = window.setTimeout(() => {
        const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setSaveStatus(`Saved ${t}`);
      }, 600);
    },
    [chapters, ensureEditableChapter, onUpdateChapter]
  );

  const handleUndo = useCallback(() => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    const current = chapters.find((c) => c.id === prev.id);
    if (current) setRedoStack((r) => [...r, current]);
    setUndoStack((u) => u.slice(0, -1));
    invalidateChapterCache(prev.id);
    onUpdateChapter({ ...prev, updatedAt: Date.now() });
    setSaveStatus('Undid edit');
  }, [undoStack, chapters, onUpdateChapter]);

  const handleRedo = useCallback(() => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    const current = chapters.find((c) => c.id === next.id);
    if (current) setUndoStack((u) => [...u, current]);
    setRedoStack((r) => r.slice(0, -1));
    invalidateChapterCache(next.id);
    onUpdateChapter({ ...next, updatedAt: Date.now() });
    setSaveStatus('Redid edit');
  }, [redoStack, chapters, onUpdateChapter]);

  const handleEditOpener = useCallback(
    (chapterId, patch) => {
      commitChapterMutation(chapterId, (ch) => ({ ...ch, ...patch }), 'Updated chapter header');
    },
    [commitChapterMutation]
  );

  const handleEditBlock = useCallback(
    (chapterId, blockIdx, patch) => {
      commitChapterMutation(
        chapterId,
        (ch) => ({
          ...ch,
          blocks: ch.blocks.map((b, i) => (i === blockIdx ? { ...b, ...patch } : b)),
        }),
        'Edited block'
      );
    },
    [commitChapterMutation]
  );

  const handleMoveBlock = useCallback(
    (chapterId, blockIdx, dir) => {
      commitChapterMutation(
        chapterId,
        (ch) => {
          const nextIdx = blockIdx + dir;
          if (nextIdx < 0 || nextIdx >= ch.blocks.length) return ch;
          const next = [...ch.blocks];
          const [moved] = next.splice(blockIdx, 1);
          next.splice(nextIdx, 0, moved);
          return { ...ch, blocks: next };
        },
        'Reordered block'
      );
    },
    [commitChapterMutation]
  );

  const handleDuplicateBlock = useCallback(
    (chapterId, blockIdx) => {
      commitChapterMutation(
        chapterId,
        (ch) => {
          const copy = { ...ch.blocks[blockIdx], id: `blk-${Date.now()}` };
          const next = [...ch.blocks];
          next.splice(blockIdx + 1, 0, copy);
          return { ...ch, blocks: next };
        },
        'Duplicated block'
      );
    },
    [commitChapterMutation]
  );

  const handleDeleteBlock = useCallback(
    (chapterId, blockIdx) => {
      commitChapterMutation(
        chapterId,
        (ch) => ({
          ...ch,
          blocks: ch.blocks.filter((_, i) => i !== blockIdx),
        }),
        'Deleted block'
      );
    },
    [commitChapterMutation]
  );

  const handleInsertBlock = useCallback(
    (chapterId, afterIdx, opt) => {
      let newBlk = { id: `blk-${Date.now()}`, type: opt.type, sectionKey: 'custom' };
      if (opt.type === 'paragraph') newBlk.text = 'New paragraph — click to type.';
      else if (opt.type === 'heading') {
        newBlk.title = 'NEW SECTION';
        newBlk.subtitle = 'Section Details';
      } else if (opt.type === 'subheading') newBlk.text = 'New Sub-heading';
      else if (opt.type === 'listItem') {
        newBlk.ordered = Boolean(opt.ordered);
        newBlk.marker = opt.ordered ? '1.' : '•';
        newBlk.text = 'List item — click to type.';
      } else if (opt.type === 'pullQuote') newBlk.text = 'Key highlight quote.';
      else if (opt.type === 'figure') {
        newBlk.src = '/images/template-preview-thumb.jpg';
        newBlk.caption = 'Figure: Click Replace to upload image';
        newBlk.widthPct = 100;
      } else if (opt.type === 'table') {
        newBlk.headers = ['Parameter', 'Existing', 'Proposed'];
        newBlk.rows = [['Metric 1', '—', '—']];
      }

      commitChapterMutation(
        chapterId,
        (ch) => {
          const next = [...ch.blocks];
          next.splice(afterIdx + 1, 0, newBlk);
          return { ...ch, blocks: next };
        },
        `Inserted ${opt.label}`
      );
    },
    [commitChapterMutation]
  );

  const handlePickFigureImage = useCallback(
    async (chapterId, targetIdx, file) => {
      try {
        const raw = await fileToDataUrl(file);
        const res = await enhanceImageAsset(raw, { sharpness: 'normal' });
        if (targetIdx === 'opener-banner') {
          commitChapterMutation(chapterId, (ch) => ({ ...ch, coverLogo: res.dataUrl, thumbnail: res.dataUrl }), 'Replaced banner');
        } else if (targetIdx === 'opener-author') {
          commitChapterMutation(chapterId, (ch) => ({ ...ch, authorPhoto: res.dataUrl }), 'Updated author photo');
        } else {
          commitChapterMutation(
            chapterId,
            (ch) => ({
              ...ch,
              blocks: ch.blocks.map((b, i) => (i === targetIdx ? { ...b, src: res.dataUrl } : b)),
            }),
            'Replaced figure'
          );
        }
      } catch {
        // ignore invalid image
      }
    },
    [commitChapterMutation]
  );

  const handleReEnhanceFigure = useCallback(
    async (chapterId, blockIdx, src) => {
      const res = await enhanceImageAsset(src, { sharpness: 'high' });
      commitChapterMutation(
        chapterId,
        (ch) => ({
          ...ch,
          blocks: ch.blocks.map((b, i) => (i === blockIdx ? { ...b, src: res.dataUrl } : b)),
        }),
        'Re-enhanced figure'
      );
    },
    [commitChapterMutation]
  );

  // ==================== LEADERSHIP EDITING ====================
  const getLeadershipList = useCallback(
    () =>
      Array.isArray(magazine.leadership) && magazine.leadership.length > 0
        ? magazine.leadership
        : createDefaultLeadership(magazine.department || 'CSE-AIML'),
    [magazine.leadership, magazine.department]
  );

  const handleUpdateLeadershipTitle = useCallback(
    (pageNum, val) => {
      const key = pageNum === 1 ? 'leadershipPage1Title' : 'leadershipPage2Title';
      onSaveMagazine({ ...magazine, [key]: val });
    },
    [magazine, onSaveMagazine]
  );

  const handleUpdateLeadershipMember = useCallback(
    (updatedMember) => {
      const list = getLeadershipList().map((m) => (m.id === updatedMember.id ? updatedMember : m));
      onSaveMagazine({ ...magazine, leadership: list });
    },
    [getLeadershipList, magazine, onSaveMagazine]
  );

  const handleMoveLeadershipMember = useCallback(
    (pageNum, id, dir) => {
      const all = getLeadershipList();
      const group = all.filter((m) => (m.page || 1) === pageNum).sort((a, b) => (a.order || 0) - (b.order || 0));
      const idx = group.findIndex((m) => m.id === id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= group.length) return;
      const reordered = [...group];
      const [item] = reordered.splice(idx, 1);
      reordered.splice(nextIdx, 0, item);
      const mapped = reordered.map((m, i) => ({ ...m, order: i + 1 }));
      const merged = all.map((m) => mapped.find((x) => x.id === m.id) || m);
      onSaveMagazine({ ...magazine, leadership: merged });
    },
    [getLeadershipList, magazine, onSaveMagazine]
  );

  const handlePickLeadershipPhoto = useCallback(async (member, file) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      setCropJob({ kind: 'leadership', member, src: dataUrl, aspect: 3 / 4 });
    } catch {
      // ignore
    }
  }, []);

  const handleSaveDefaultLeadership = useCallback(async () => {
    await saveDefaultLeadership(getLeadershipList());
    setSavedDefaultToast(true);
    window.setTimeout(() => setSavedDefaultToast(false), 2000);
  }, [getLeadershipList]);

  const handleUseDefaultLeadership = useCallback(async () => {
    const def = await loadDefaultLeadership();
    if (def && Array.isArray(def)) {
      onSaveMagazine({ ...magazine, leadership: def });
    }
  }, [magazine, onSaveMagazine]);

  const pages = useMemo(
    () =>
      buildIssueBookPages(magazine, issueLayout, customLogoSrc, {
        pageWidth: ISSUE_PAGE_W,
        pageHeight: ISSUE_PAGE_H,
        qrDataUrl,
        onZoomFigure: setLightboxFigure,
        onJumpToPage: jumpToPage,
        columns: settings.columns,
        editMode,
        showChapterTabs: settings.showChapterTabs,
        showContributorsPage: settings.showContributorsPage,
        enableCoverSweep: settings.enableCoverSweep,
        selectedFigId,
        onSelectFig: setSelectedFigId,
        onEditOpener: handleEditOpener,
        onEditBlock: handleEditBlock,
        onMoveBlock: handleMoveBlock,
        onDuplicateBlock: handleDuplicateBlock,
        onDeleteBlock: handleDeleteBlock,
        onInsertBlock: handleInsertBlock,
        onPickFigureImage: handlePickFigureImage,
        onCropFigure: (chapterId, blockIdx, src) => setCropJob({ kind: 'figure', chapterId, blockIdx, src, aspect: null }),
        onReEnhanceFigure: handleReEnhanceFigure,
        onUpdateEditorNote: (patch) => onSaveMagazine({ ...magazine, ...patch }),
        onUpdateLeadershipTitle: handleUpdateLeadershipTitle,
        onUpdateLeadershipMember: handleUpdateLeadershipMember,
        onMoveLeadershipMember: handleMoveLeadershipMember,
        onPickLeadershipPhoto: handlePickLeadershipPhoto,
        onSaveDefaultLeadership: handleSaveDefaultLeadership,
        onUseDefaultLeadership: handleUseDefaultLeadership,
        savedDefaultToast,
      }),
    [
      magazine,
      issueLayout,
      customLogoSrc,
      qrDataUrl,
      jumpToPage,
      settings.columns,
      settings.showChapterTabs,
      settings.showContributorsPage,
      settings.enableCoverSweep,
      editMode,
      selectedFigId,
      handleEditOpener,
      handleEditBlock,
      handleMoveBlock,
      handleDuplicateBlock,
      handleDeleteBlock,
      handleInsertBlock,
      handlePickFigureImage,
      handleReEnhanceFigure,
      onSaveMagazine,
      handleUpdateLeadershipTitle,
      handleUpdateLeadershipMember,
      handleMoveLeadershipMember,
      handlePickLeadershipPhoto,
      handleSaveDefaultLeadership,
      handleUseDefaultLeadership,
      savedDefaultToast,
    ]
  );

  useEffect(() => {
    if (pages.length > 0 && currentPage >= pages.length) {
      setCurrentPage(Math.max(0, pages.length - 1));
    }
  }, [pages.length, currentPage]);

  const jumpedInitialRef = useRef(false);
  useEffect(() => {
    if (!initialChapterId || jumpedInitialRef.current) return;
    const targetStart = chapterStartMap[initialChapterId];
    if (targetStart) {
      jumpedInitialRef.current = true;
      setCurrentPage(targetStart);
      window.setTimeout(() => pageFlipRef.current?.turnToPage(targetStart), 120);
    }
  }, [initialChapterId, chapterStartMap]);

  const activePageMeta = pages[currentPage] || pages[0];
  const currentChapterId = activePageMeta?.chapterId || issueLayout.chapterEntries[0]?.chapter?.id || null;

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = window.location.origin + window.location.pathname;
    const params = new URLSearchParams();
    params.set('issue', magazine.id);
    if (shareScope === 'chapter' && currentChapterId) {
      params.set('chapter', currentChapterId);
    }
    if (sharePassword.trim()) {
      params.set('pwd', btoa(unescape(encodeURIComponent(sharePassword.trim()))));
    }
    if (shareExpiry) {
      params.set('exp', shareExpiry);
    }
    return `${base}?${params.toString()}`;
  }, [magazine.id, shareScope, currentChapterId, sharePassword, shareExpiry]);

  useEffect(() => {
    if (!shareUrl) return;
    generateQrDataUrl(shareUrl, { width: 220 }).then((url) => {
      if (url) setQrDataUrl(url);
    });
  }, [shareUrl]);

  // Mount StPageFlip with crisp ~700ms curved page flip
  useEffect(() => {
    if (viewMode !== 'flip' || pages.length === 0) return undefined;
    const el = bookContainerRef.current;
    if (!el) return undefined;
    const nodes = el.querySelectorAll('.flip-page');
    if (!nodes.length) return undefined;

    let instance = null;
    try {
      instance = new PageFlip(el, {
        width: displayPageW,
        height: displayPageH,
        size: 'fixed',
        minWidth: 160,
        maxWidth: 2800,
        minHeight: 160,
        maxHeight: 2800,
        maxShadowOpacity: 0.42,
        showCover: true,
        mobileScrollSupport: true,
        usePortrait: isSinglePage,
        flippingTime: 850,
        drawShadow: true,
        autoSize: false,
        clickEventForward: false,
        useMouseEvents: !editMode,
        showPageCorners: !editMode,
        startPage: Math.min(currentPage, Math.max(0, pages.length - 1)),
      });
      instance.loadFromHTML(nodes);
      instance.on('flip', (e) => {
        setCurrentPage(e.data);
        if (soundEnabledRef.current) playPageTurnSound();
      });
      pageFlipRef.current = instance;
    } catch {
      pageFlipRef.current = null;
    }

    return () => {
      try {
        instance?.destroy();
      } catch {
        // ignore cleanup error
      }
      pageFlipRef.current = null;
    };
  }, [viewMode, pages.length, displayPageW, displayPageH, isSinglePage, settings.columns, editMode]);

  const handlePrev = useCallback(() => {
    wakeChrome();
    unlockPageTurnAudio();
    if (viewMode === 'flip') pageFlipRef.current?.flipPrev();
    else jumpToPage(Math.max(0, currentPage - 1));
  }, [viewMode, currentPage, jumpToPage, wakeChrome]);

  const handleNext = useCallback(() => {
    wakeChrome();
    unlockPageTurnAudio();
    if (viewMode === 'flip') pageFlipRef.current?.flipNext();
    else jumpToPage(Math.min(pages.length - 1, currentPage + 1));
  }, [viewMode, currentPage, pages.length, jumpToPage, wakeChrome]);

  const handlePrevChapter = useCallback(() => {
    const entries = issueLayout.chapterEntries;
    if (!entries.length) return;
    let target = entries[0];
    for (const e of entries) {
      if (e.startPage < currentPage) target = e;
    }
    jumpToPage(target.startPage);
  }, [issueLayout.chapterEntries, currentPage, jumpToPage]);

  const handleNextChapter = useCallback(() => {
    const entries = issueLayout.chapterEntries;
    if (!entries.length) return;
    const next = entries.find((e) => e.startPage > currentPage);
    if (next) jumpToPage(next.startPage);
  }, [issueLayout.chapterEntries, currentPage, jumpToPage]);

  // Auto-play loop
  useEffect(() => {
    if (!autoPlay) return undefined;
    const id = window.setInterval(() => {
      if (currentPage >= pages.length - 1) jumpToPage(0);
      else handleNext();
    }, 12000);
    return () => window.clearInterval(id);
  }, [autoPlay, currentPage, pages.length, handleNext, jumpToPage]);

  // In-book Search across all chapters
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const results = [];
    issueLayout.visibleChapters.forEach((ch, ci) => {
      const chNum = ch.displayNumber || ci + 1;
      const fields = [
        ch.title,
        ch.author,
        ch.abstract,
        ch.introduction,
        ch.architecture,
        ch.algorithm,
        ch.results,
        ch.applications,
        ch.conclusion,
        ...(ch.blocks || []).map((b) => b.text || b.title || ''),
      ];
      const combined = fields.filter(Boolean).join(' ').replace(/\s+/g, ' ');
      const idx = combined.toLowerCase().indexOf(q);
      if (idx !== -1) {
        const start = Math.max(0, idx - 45);
        const end = Math.min(combined.length, idx + q.length + 75);
        const snippet = (start > 0 ? '…' : '') + combined.slice(start, end) + (end < combined.length ? '…' : '');
        // Find exact page in flatContentPages if possible
        const exactPageIdx = pages.findIndex(
          (p) => p.chapterId === ch.id
        );
        results.push({
          chapterId: ch.id,
          chapterNum: chNum,
          chapterTitle: ch.title,
          department: ch.department || 'Research',
          snippet,
          pageIndex: exactPageIdx >= 0 ? exactPageIdx : chapterStartMap[ch.id] || 1,
        });
      }
    });
    return results;
  }, [searchQuery, issueLayout.visibleChapters, pages, chapterStartMap]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      wakeChrome();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowSearchModal(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (editMode) {
          e.preventDefault();
          handleUndo();
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (editMode) {
          e.preventDefault();
          handleRedo();
          return;
        }
      }
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === ']') {
        handleNextChapter();
      } else if (e.key === '[') {
        handlePrevChapter();
      } else if (e.key === 'e' || e.key === 'E') {
        setEditMode((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'p' || e.key === 'P') {
        setPresentationMode((v) => !v);
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGoTo(true);
      } else if (e.key === '?') {
        setShowShortcuts((v) => !v);
      } else if (e.key === 'Escape') {
        if (lightboxFigure) setLightboxFigure(null);
        else if (showSearchModal) setShowSearchModal(false);
        else if (showSettingsMenu) setShowSettingsMenu(false);
        else if (showZoomPopover) setShowZoomPopover(false);
        else if (showChaptersDrawer) setShowChaptersDrawer(false);
        else if (showShare) setShowShare(false);
        else if (showPdfModal) setShowPdfModal(false);
        else if (showShortcuts) setShowShortcuts(false);
        else if (showGoTo) setShowGoTo(false);
        else if (presentationMode) setPresentationMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    wakeChrome,
    handleNext,
    handlePrev,
    handleNextChapter,
    handlePrevChapter,
    toggleFullscreen,
    lightboxFigure,
    showSearchModal,
    showSettingsMenu,
    showZoomPopover,
    showChaptersDrawer,
    showShare,
    showPdfModal,
    showShortcuts,
    showGoTo,
    presentationMode,
  ]);

  // Trigger print PDF
  const startPrint = (layout, scope) => {
    setPdfLayout(layout);
    setPdfScope(scope);
    setShowPdfModal(false);
    setPrintJob({ layout, scope });
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => setPrintJob(null), 500);
    }, 180);
  };

  const printPages = useMemo(() => {
    if (!printJob) return [];
    if (printJob.scope === 'issue') return pages;
    return pages.filter((p) => p.chapterId === printJob.scope);
  }, [printJob, pages]);

  const totalPages = pages.length;
  const innerTotal = Math.max(0, totalPages - 2);
  const isClosedFront = !isSinglePage && currentPage === 0;
  const isClosedBack = !isSinglePage && totalPages > 1 && currentPage >= totalPages - 1;
  const isOpenSpread = !isSinglePage && !isClosedFront && !isClosedBack;

  const canPrev = currentPage > 0;
  const canNext = currentPage < totalPages - 1;

  let pageLabelText = 'Cover';
  let progressPct = 0;

  if (currentPage === 0) {
    pageLabelText = 'Cover';
    progressPct = 0;
  } else if (currentPage >= totalPages - 1) {
    pageLabelText = 'Back cover';
    progressPct = 100;
  } else if (isSinglePage) {
    pageLabelText = `Page ${currentPage} of ${innerTotal}`;
    progressPct = Math.round((currentPage / Math.max(1, totalPages - 1)) * 100);
  } else {
    const leftInner = currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1);
    const rightInner = Math.min(innerTotal, leftInner + 1);
    pageLabelText = `Pages ${leftInner}–${rightInner} of ${innerTotal}`;
    progressPct = Math.round((rightInner / Math.max(1, totalPages - 1)) * 100);
  }

  const bookTranslateX = isClosedFront
    ? -Math.round(displayPageW / 2)
    : isClosedBack
    ? Math.round(displayPageW / 2)
    : 0;

  const chapterTickForPosition = (pct) => {
    const idx = Math.max(0, Math.min(totalPages - 1, Math.round((pct / 100) * (totalPages - 1))));
    if (idx === 0) return 'Front Cover';
    if (idx >= totalPages - 1) return 'Back Cover';
    const entry = [...issueLayout.chapterEntries]
      .reverse()
      .find((e) => e.startPage <= idx);
    if (entry) {
      return `Ch ${entry.chapter.displayNumber}: ${entry.chapter.title} · p. ${idx}`;
    }
    return `Page ${idx} of ${innerTotal}`;
  };

  const bookKey = `${magazine.id}-${viewMode}-${displayPageW}-${displayPageH}-${isSinglePage}-${settings.columns}-${editMode}-${chapters.length}-${pages.length}`;
  const isDark = settings.darkBackdrop;
  const chromeOpacityClass = presentationMode
    ? 'opacity-0 pointer-events-none'
    : chromeVisible
    ? 'opacity-100'
    : 'opacity-0 pointer-events-none';

  return (
    <div
      ref={readerRootRef}
      onMouseMove={wakeChrome}
      onTouchStart={wakeChrome}
      className={`fixed inset-0 z-50 overflow-hidden select-none ${
        isDark ? 'ref-backdrop-dark' : 'ref-backdrop-light'
      }`}
      style={{ width: '100vw', height: '100dvh' }}
    >
      {/* Hidden measurement probe matching exact 620×812 page width */}
      <div
        aria-hidden="true"
        className="print-hide"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: `${ISSUE_PAGE_W}px`,
          visibility: 'hidden',
          pointerEvents: 'none',
        }}
      >
        <div ref={headerMeasureRef}>
          <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
        </div>
        <div
          ref={footerMeasureRef}
          style={{
            width: `${ISSUE_PAGE_W - ISSUE_PAD_X * 2}px`,
            paddingTop: 6,
            borderTop: '1px solid #e2e8f0',
            fontSize: '9px',
          }}
        >
          1 AI INNOVATION
        </div>
      </div>

      {/* ==================== TOP-LEFT FLOATING ROUND BOOKMARK BUTTON ==================== */}
      <button
        type="button"
        onClick={() => setShowChaptersDrawer((v) => !v)}
        title="Contents & Chapters"
        aria-label="Open Contents and Chapters"
        className={`print-hide ref-round-btn fixed top-6 left-6 z-40 w-11 h-11 transition-opacity duration-300 ${chromeOpacityClass}`}
      >
        <Bookmark className="w-5 h-5" />
      </button>

      {/* ==================== "ENTER FULL SCREEN" RECOVERY PILL (bottom-right, never overlaps top buttons) ==================== */}
      {!isFullscreen && !presentationMode && (
        <button
          type="button"
          onClick={toggleFullscreen}
          className={`print-hide fixed bottom-5 right-6 z-40 px-3.5 h-9 rounded-full bg-white border-2 border-[#F26522] text-[#F26522] hover:bg-[#F26522] hover:text-white text-xs font-bold shadow-md transition-all duration-300 whitespace-nowrap ${chromeOpacityClass}`}
        >
          Enter full screen
        </button>
      )}

      {/* ==================== TOP-RIGHT FLOATING ROUND BUTTON ROW ==================== */}
      <div
        className={`print-hide fixed top-5 right-5 z-40 flex items-center gap-1.5 transition-opacity duration-300 ${chromeOpacityClass}`}
      >
        {/* Zoom */}
        <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowZoomPopover((v) => !v);
                setShowSettingsMenu(false);
              }}
              title="Zoom"
              aria-label="Zoom"
              className="ref-round-btn w-10 h-10 xl:w-11 xl:h-11"
            >
            <ZoomIn className="w-[18px] h-[18px]" />
          </button>
          {showZoomPopover && (
            <div className="absolute right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl p-2 flex items-center gap-1.5 z-50">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-2 py-1 text-xs font-bold text-slate-800 tabular-nums"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Search (Ctrl+F) */}
        <button
          type="button"
          onClick={() => setShowSearchModal(true)}
          title="Search in Book (Ctrl+F)"
          aria-label="Search in book"
          className="ref-round-btn w-10 h-10 xl:w-11 xl:h-11"
        >
          <Search className="w-[18px] h-[18px]" />
        </button>

        {/* Sound */}
        <button
          type="button"
          onClick={() => {
            unlockPageTurnAudio();
            const next = !soundEnabled;
            setSoundEnabled(next);
            updateSetting({ soundEnabled: next });
            if (next) playPageTurnSound();
          }}
          title={soundEnabled ? 'Mute page-turn sound' : 'Enable page-turn sound'}
          aria-label="Toggle sound"
          className={`ref-round-btn w-10 h-10 xl:w-11 xl:h-11 ${soundEnabled ? '!bg-[#F26522] !text-white' : ''}`}
        >
          {soundEnabled ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
        </button>

        {/* Fullscreen */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
          aria-label="Toggle fullscreen"
          className="ref-round-btn w-11 h-11"
        >
          {isFullscreen ? <Minimize2 className="w-[18px] h-[18px]" /> : <Maximize2 className="w-[18px] h-[18px]" />}
        </button>

        {/* Share */}
        <button
          type="button"
          onClick={() => setShowShare(true)}
          title="Share & QR"
          aria-label="Share"
          className="ref-round-btn w-11 h-11"
        >
          <Share2 className="w-[18px] h-[18px]" />
        </button>

        {/* Download PDF */}
        <button
          type="button"
          onClick={() => setShowPdfModal(true)}
          title="Download PDF"
          aria-label="Download PDF"
          className="ref-round-btn w-11 h-11"
        >
          <Download className="w-[18px] h-[18px]" />
        </button>

        {/* Edit Mode (E) */}
        <button
          type="button"
          onClick={() => setEditMode((v) => !v)}
          title="Edit Book Content (E)"
          aria-label="Toggle Edit Mode"
          className={`ref-round-btn w-10 h-10 xl:w-11 xl:h-11 ${editMode ? '!bg-[#F26522] !text-white' : ''}`}
        >
          <Pencil className="w-[17px] h-[17px]" />
        </button>

        {/* Present */}
        <button
          type="button"
          onClick={() => setPresentationMode((v) => !v)}
          title="Presentation Mode (P)"
          aria-label="Presentation mode"
          className="hidden sm:inline-flex ref-round-btn w-11 h-11"
        >
          <Presentation className="w-[18px] h-[18px]" />
        </button>

        {/* Settings Gear */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowSettingsMenu((v) => !v);
              setShowZoomPopover(false);
            }}
            title="Reader Settings & Edit"
            aria-label="Settings"
            className="ref-round-btn w-11 h-11"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
          {showSettingsMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-2xl p-2 z-50 text-xs text-slate-800 space-y-1">
              <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                <span className="font-semibold">Open in full screen</span>
                <input
                  type="checkbox"
                  checked={settings.openInFullscreen}
                  onChange={(e) => updateSetting({ openInFullscreen: e.target.checked })}
                  className="accent-[#F26522]"
                />
              </label>

              <button
                type="button"
                onClick={() => updateSetting({ darkBackdrop: !settings.darkBackdrop })}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-50"
              >
                <span className="flex items-center gap-2 font-semibold">
                  {settings.darkBackdrop ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {settings.darkBackdrop ? 'Light backdrop' : 'Dark backdrop'}
                </span>
              </button>

              <div className="flex items-center justify-between px-2.5 py-2">
                <span className="font-semibold">Columns</span>
                <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => updateSetting({ columns: 1 })}
                    className={`px-2.5 py-0.5 ${settings.columns === 1 ? 'bg-[#F26522] text-white' : 'bg-white text-slate-600'}`}
                  >
                    1
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSetting({ columns: 2 })}
                    className={`px-2.5 py-0.5 ${settings.columns === 2 ? 'bg-[#F26522] text-white' : 'bg-white text-slate-600'}`}
                  >
                    2
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 my-1" />

              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Polish Features
              </div>
              {[
                { key: 'showAtAGlance', label: 'At a Glance Chips' },
                { key: 'showPullQuotes', label: 'Pull-Quotes' },
                { key: 'showChapterTabs', label: 'Chapter Side Tabs' },
                { key: 'showContributorsPage', label: 'Contributors Page' },
                { key: 'showEditorsNote', label: "Editor's Note Page" },
                { key: 'enableThumbStrip', label: 'Bottom Thumbnail Strip' },
                { key: 'enableIntro', label: 'Opening Intro' },
                { key: 'enableCoverTilt', label: '3D Cover Tilt' },
                { key: 'enableCoverSweep', label: 'Cover Light Sweep' },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <span className="font-medium text-slate-700">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[opt.key])}
                    onChange={(e) => updateSetting({ [opt.key]: e.target.checked })}
                    className="accent-[#F26522]"
                  />
                </label>
              ))}

              <div className="border-t border-slate-100 my-1" />

              <button
                type="button"
                onClick={() => {
                  setViewMode((m) => (m === 'flip' ? 'scroll' : 'flip'));
                  setShowSettingsMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 font-semibold"
              >
                {viewMode === 'flip' ? <ScrollText className="w-3.5 h-3.5 text-[#F26522]" /> : <BookOpen className="w-3.5 h-3.5 text-[#F26522]" />}
                Switch to {viewMode === 'flip' ? 'Scroll View' : 'Flip View'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowChaptersDrawer(true);
                  setShowSettingsMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 font-semibold"
              >
                <Layers className="w-3.5 h-3.5 text-[#F26522]" />
                Edit Chapters ({chapters.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowIssueSettingsModal(true);
                  setShowSettingsMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 font-semibold"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#F26522]" />
                Issue Settings
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutoPlay((v) => !v);
                  setShowSettingsMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 font-semibold"
              >
                {autoPlay ? <Pause className="w-3.5 h-3.5 text-[#F26522]" /> : <Play className="w-3.5 h-3.5 text-[#F26522]" />}
                {autoPlay ? 'Pause Auto-Play' : 'Auto-Play (12s)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowGoTo(true);
                  setShowSettingsMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 font-semibold"
              >
                <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                Go to Page (G)
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowShortcuts(true);
                  setShowSettingsMenu(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 font-semibold"
              >
                <Keyboard className="w-3.5 h-3.5 text-slate-500" />
                Keyboard Shortcuts (?)
              </button>
            </div>
          )}
        </div>

        {/* Close (X) */}
        <button
          type="button"
          onClick={handleClose}
          title="Close & return to Library"
          aria-label="Close reader"
          className="ref-round-btn w-11 h-11"
        >
          <X className="w-[18px] h-[18px]" />
        </button>
      </div>

      {/* ==================== LARGE SIDE ARROW BUTTONS (56px, centred in side gaps) ==================== */}
      {!isSinglePage && (
        <>
          <button
            type="button"
            disabled={!canPrev}
            onClick={handlePrev}
            aria-label="Previous spread"
            className={`print-hide ref-round-btn fixed left-6 top-1/2 -translate-y-1/2 w-14 h-14 z-40 transition-opacity duration-300 ${chromeOpacityClass}`}
          >
            <ChevronLeft className="w-7 h-7" />
          </button>
          <button
            type="button"
            disabled={!canNext}
            onClick={handleNext}
            aria-label="Next spread"
            className={`print-hide ref-round-btn fixed right-6 top-1/2 -translate-y-1/2 w-14 h-14 z-40 transition-opacity duration-300 ${chromeOpacityClass}`}
          >
            <ChevronRight className="w-7 h-7" />
          </button>
        </>
      )}

      {/* ==================== MAIN FLIPBOOK STAGE (EXACT REFERENCE SPACING) ==================== */}
      {viewMode === 'flip' ? (
        <main
          className={`print-hide fixed inset-0 flex justify-center ${
            zoom > 1 ? 'overflow-auto items-center' : 'overflow-hidden items-start'
          }`}
          style={{ paddingTop: zoom > 1 ? 0 : `${topGapPx}px` }}
        >
          <div
            className="ref-book-shell shrink-0"
            style={{
              width: `${isSinglePage ? displayPageW : displayPageW * 2}px`,
              height: `${displayPageH}px`,
              transform:
                isClosedFront && settings.enableCoverTilt && !editMode
                  ? `translateX(${bookTranslateX}px) perspective(1800px) rotateX(${coverTilt.rx}deg) rotateY(${coverTilt.ry}deg)`
                  : `translateX(${bookTranslateX}px)`,
            }}
            onMouseMove={(e) => {
              if (!isClosedFront || !settings.enableCoverTilt || editMode) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = (e.clientX - rect.left) / rect.width - 0.5;
              const ny = (e.clientY - rect.top) / rect.height - 0.5;
              setCoverTilt({
                rx: Number((-ny * 6).toFixed(2)),
                ry: Number((nx * 6).toFixed(2)),
              });
            }}
            onMouseLeave={() => setCoverTilt({ rx: 0, ry: 0 })}
            onClick={() => {
              if (isClosedFront) {
                setCoverTilt({ rx: 0, ry: 0 });
                handleNext();
              }
            }}
          >
            <div
              className="relative overflow-visible"
              style={{
                width: `${isSinglePage ? displayPageW : displayPageW * 2}px`,
                height: `${displayPageH}px`,
              }}
            >
              {/* Realistic drop shadow matching exact visible closed cover or open spread */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 transition-all duration-700"
                style={{
                  left: isClosedFront ? `${displayPageW}px` : 0,
                  width: isClosedFront || isClosedBack || isSinglePage ? `${displayPageW}px` : `${displayPageW * 2}px`,
                  boxShadow:
                    isClosedFront || isClosedBack
                      ? '0 14px 40px rgba(0, 0, 0, 0.25)'
                      : '0 12px 40px rgba(20, 30, 60, 0.18)',
                }}
              />

              {isOpenSpread && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 ref-spine-shadow z-20"
                />
              )}

              <div key={bookKey} ref={bookContainerRef} className="mx-auto">
                {pages.map((p, idx) => (
                  <div
                    key={`${magazine.id}-p-${idx}`}
                    className="flip-page"
                    style={{ width: `${displayPageW}px`, height: `${displayPageH}px`, borderRadius: 0 }}
                  >
                    <div className="flip-page-scaler">
                      <div
                        className="flip-page-scaler-inner"
                        style={{
                          width: `${ISSUE_PAGE_W}px`,
                          height: `${ISSUE_PAGE_H}px`,
                          transform: `scale(${displayScale})`,
                        }}
                      >
                        {p.render(idx + 1, pages.length, { singlePage: isSinglePage })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main
          ref={scrollContainerRef}
          className="print-hide fixed inset-0 overflow-y-auto px-4 py-8"
        >
          <div className="max-w-[780px] mx-auto space-y-6 pb-24">
            {pages.map((p, idx) => (
              <section
                key={`${magazine.id}-sp-${idx}`}
                ref={(el) => (scrollPageRefs.current[idx] = el)}
                className="bg-white shadow-lg mx-auto overflow-hidden"
                style={{ width: ISSUE_PAGE_W, height: ISSUE_PAGE_H }}
              >
                {p.render(idx + 1, pages.length, { singlePage: true })}
              </section>
            ))}
          </div>
        </main>
      )}

      {/* Presentation Mode bottom progress line & exit trigger */}
      {presentationMode && (
        <>
          <div className="print-hide fixed inset-x-0 bottom-0 h-1 bg-black/10 z-50">
            <div className="h-full bg-[#F26522] transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
          <button
            type="button"
            onClick={() => setPresentationMode(false)}
            className="print-hide fixed top-4 right-4 z-50 opacity-0 hover:opacity-100 focus:opacity-100 px-3 py-1.5 rounded-full bg-slate-900/80 text-white text-xs font-semibold"
          >
            Exit Presentation (Esc)
          </button>
        </>
      )}

      {/* ==================== BOTTOM-LEFT APP MARK ("Digital Project Magazine") ==================== */}
      <div
        className={`print-hide fixed left-6 bottom-5 z-40 hidden sm:flex items-center gap-2 transition-opacity duration-300 ${chromeOpacityClass}`}
        style={{
          fontSize: '16px',
          color: isDark ? '#cbd5e1' : '#475569',
          fontFamily: "Cambria, Georgia, 'Times New Roman', serif",
        }}
      >
        <BookOpen className="w-5 h-5" style={{ color: '#F26522' }} />
        <span className="font-semibold tracking-tight">Digital Project Magazine</span>
      </div>

      {/* ==================== BOTTOM HOVER THUMBNAIL STRIP ==================== */}
      {settings.enableThumbStrip && !presentationMode && (
        <div
          className="print-hide fixed inset-x-0 bottom-0 z-30 h-16 pointer-events-auto"
          onMouseEnter={() => setShowThumbStrip(true)}
          onMouseLeave={() => setShowThumbStrip(false)}
        >
          {showThumbStrip && (
            <div className="absolute inset-x-4 bottom-16 mx-auto max-w-4xl rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl p-2.5 flex items-center gap-2 overflow-x-auto">
              {pages.map((p, idx) => {
                const isActive = idx === currentPage || (!isSinglePage && isOpenSpread && Math.abs(idx - currentPage) <= 1 && Math.floor((idx + 1) / 2) === Math.floor((currentPage + 1) / 2));
                return (
                  <button
                    key={`th-${idx}`}
                    type="button"
                    onClick={() => jumpToPage(idx)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-left transition-all ${
                      isActive
                        ? 'border-[#F26522] bg-orange-50 text-[#F26522] font-bold shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="text-[8.5px] uppercase tracking-wider opacity-70 truncate max-w-[84px]">
                      {p.group || 'Page'}
                    </div>
                    <div className="text-[11px] font-semibold truncate max-w-[84px]">
                      {p.isCover ? p.label : `p.${p.innerPageNumber} · ${p.label}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== BOTTOM CENTRED CONTROL STRIP ==================== */}
      <div
        className={`print-hide fixed inset-x-0 z-40 flex items-center justify-center gap-3 px-4 transition-opacity duration-300 ${chromeOpacityClass}`}
        style={{ bottom: '18px' }}
      >
        <button
          type="button"
          disabled={!canPrev}
          onClick={handlePrev}
          aria-label="Previous"
          className="ref-round-btn w-11 h-11 shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          disabled={!canNext}
          onClick={handleNext}
          aria-label="Next"
          className="ref-round-btn w-11 h-11 shrink-0"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Thin progress bar (max 560px, 6px high, #CBD5E1 track, orange fill, chapter ticks, hover tooltip) */}
        <div
          className="relative flex-1 max-w-[560px] h-6 flex items-center cursor-pointer"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            setBarHover({ pct, label: chapterTickForPosition(pct) });
          }}
          onMouseLeave={() => setBarHover(null)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            jumpToPage(Math.min(totalPages - 1, Math.round(pct * (totalPages - 1))));
          }}
        >
          {barHover && (
            <div
              className="pointer-events-none absolute -top-7 px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-md"
              style={{ left: `${barHover.pct}%`, transform: 'translateX(-50%)' }}
            >
              {barHover.label}
            </div>
          )}
          <div className="relative w-full h-[6px] rounded-full overflow-hidden" style={{ backgroundColor: isDark ? '#334155' : '#CBD5E1' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: '#F26522' }}
            />
            {issueLayout.chapterEntries.map((ce) => (
              <span
                key={ce.chapter.id}
                title={`Ch ${ce.chapter.displayNumber}: ${ce.chapter.title}`}
                className="absolute inset-y-0 w-[1.5px] bg-white/80"
                style={{ left: `${Math.min(98, (ce.startPage / Math.max(1, totalPages - 1)) * 100)}%` }}
              />
            ))}
          </div>
        </div>

        <span
          className="shrink-0 tabular-nums hidden md:inline"
          style={{ fontSize: '13px', color: isDark ? '#cbd5e1' : '#64748b' }}
        >
          {pageLabelText}
        </span>
      </div>

      {/* ==================== CHAPTERS / EDIT DRAWER ==================== */}
      {showChaptersDrawer && (
        <ChaptersDrawer
          chapters={chapters}
          chapterStartMap={chapterStartMap}
          accentColor="#F26522"
          onClose={() => setShowChaptersDrawer(false)}
          onJumpToChapter={(chId) => {
            const p = chapterStartMap[chId];
            if (p) jumpToPage(p);
            setShowChaptersDrawer(false);
          }}
          onReorder={(next) => onReorderChapters(magazine.id, next)}
          onUpdateChapter={(ch) => {
            invalidateChapterCache(ch.id);
            onUpdateChapter(ch);
          }}
          onReplaceDocument={onReplaceChapterDoc}
          onToggleHidden={(ch) => {
            invalidateChapterCache(ch.id);
            onToggleChapterHidden(ch);
          }}
          onDeleteChapter={(ch) => {
            invalidateChapterCache(ch.id);
            onDeleteChapter(ch);
          }}
          onAddChaptersClick={() => {
            setShowChaptersDrawer(false);
            onOpenImportModal(magazine.id);
          }}
        />
      )}

      {showIssueSettingsModal && (
        <IssueSettingsModal
          mode="edit"
          initialMagazine={magazine}
          onClose={() => setShowIssueSettingsModal(false)}
          onSave={async (updated) => {
            await onSaveMagazine(updated);
            setShowIssueSettingsModal(false);
          }}
        />
      )}

      {/* Share Modal */}
      {showShare && (
        <div className="print-hide fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowShare(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl text-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-base">Share Magazine</h3>
              <button type="button" onClick={() => setShowShare(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold mb-3">
              <button type="button" onClick={() => setShareScope('issue')} className={`px-3 py-1.5 rounded-md ${shareScope === 'issue' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'}`}>
                Whole Issue
              </button>
              <button type="button" disabled={!currentChapterId} onClick={() => setShareScope('chapter')} className={`px-3 py-1.5 rounded-md disabled:opacity-40 ${shareScope === 'chapter' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'}`}>
                Current Chapter
              </button>
            </div>
            {qrDataUrl && (
              <div className="flex flex-col items-center my-3">
                <img src={qrDataUrl} alt="Share QR code" className="w-40 h-40 border border-slate-200 rounded-xl p-2 bg-white" />
                <span className="text-[11px] text-slate-500 mt-1">Scan to open this magazine</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Optional Password</label>
                <input
                  type="text"
                  value={sharePassword}
                  onChange={(e) => setSharePassword(e.target.value)}
                  placeholder="Leave blank for public"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs outline-none focus:border-[#F26522]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Optional Expiry Date</label>
                <input
                  type="date"
                  value={shareExpiry}
                  onChange={(e) => setShareExpiry(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs outline-none focus:border-[#F26522]"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 mt-3">
              <input type="text" readOnly value={shareUrl} className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 outline-none" />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(shareUrl);
                  setShareCopied(true);
                  window.setTimeout(() => setShareCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-white text-xs font-semibold bg-[#F26522]"
              >
                {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {shareCopied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export PDF Modal */}
      {showPdfModal && (
        <div className="print-hide fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowPdfModal(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl text-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-base">Export PDF</h3>
              <button type="button" onClick={() => setShowPdfModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Scope</label>
            <select
              value={pdfScope}
              onChange={(e) => setPdfScope(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs mb-4 outline-none"
            >
              <option value="issue">Whole Magazine Issue ({pages.length} pages)</option>
              {issueLayout.chapterEntries.map((ce) => (
                <option key={ce.chapter.id} value={ce.chapter.id}>
                  Chapter {ce.chapter.displayNumber}: {ce.chapter.title}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => startPrint('single', pdfScope)}
                className="flex flex-col items-center gap-1 p-3 rounded-xl border border-slate-200 hover:border-[#F26522] text-xs font-semibold"
              >
                <Printer className="w-5 h-5 text-[#F26522]" />
                Single Page A4
              </button>
              <button
                type="button"
                onClick={() => startPrint('two-up', pdfScope)}
                className="flex flex-col items-center gap-1 p-3 rounded-xl border border-slate-200 hover:border-[#F26522] text-xs font-semibold"
              >
                <BookOpen className="w-5 h-5 text-[#0E7C7B]" />
                2-Up Spread
              </button>
            </div>
          </div>
        </div>
      )}

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      {showGoTo && <GoToPageModal totalPages={totalPages} currentPage={currentPage} onJump={jumpToPage} onClose={() => setShowGoTo(false)} />}
      {lightboxFigure && <FigureLightbox figure={lightboxFigure} onClose={() => setLightboxFigure(null)} />}

      {editMode && (
        <InlineEditToolbar
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          saveStatus={saveStatus}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onOpenHistory={() => setShowHistoryModal(true)}
          onResetOriginal={() => {
            const targetCh = chapters.find((c) => c.id === currentChapterId);
            if (!targetCh?.originalSnapshot) return;
            if (!window.confirm(`Reset "${targetCh.title}" back to original imported document?`)) return;
            invalidateChapterCache(targetCh.id);
            onUpdateChapter({ ...targetCh, ...targetCh.originalSnapshot, updatedAt: Date.now() });
            setSaveStatus('Restored original');
          }}
          onExitEdit={() => {
            setEditMode(false);
            setSelectedFigId(null);
          }}
        />
      )}

      {showHistoryModal && (
        <ChapterHistoryModal
          chapter={chapters.find((c) => c.id === currentChapterId) || chapters[0]}
          onRestoreVersion={(ver) => {
            const targetCh = chapters.find((c) => c.id === currentChapterId) || chapters[0];
            if (!targetCh) return;
            invalidateChapterCache(targetCh.id);
            onUpdateChapter({
              ...targetCh,
              title: ver.title || targetCh.title,
              author: ver.author ?? targetCh.author,
              department: ver.department || targetCh.department,
              blocks: ver.blocks,
              updatedAt: Date.now(),
            });
            setShowHistoryModal(false);
            setSaveStatus('Restored version');
          }}
          onResetOriginal={() => {
            const targetCh = chapters.find((c) => c.id === currentChapterId) || chapters[0];
            if (!targetCh?.originalSnapshot) return;
            invalidateChapterCache(targetCh.id);
            onUpdateChapter({ ...targetCh, ...targetCh.originalSnapshot, updatedAt: Date.now() });
            setShowHistoryModal(false);
            setSaveStatus('Restored original');
          }}
          onClose={() => setShowHistoryModal(false)}
        />
      )}

      {cropJob && (
        <FigureCropModal
          src={cropJob.src}
          initialAspect={cropJob.aspect}
          title={cropJob.kind === 'leadership' ? 'Crop 3:4 Portrait Photo' : 'Crop & Adjust Figure'}
          onClose={() => setCropJob(null)}
          onApply={(croppedDataUrl, focal) => {
            if (cropJob.kind === 'leadership') {
              handleUpdateLeadershipMember({
                ...cropJob.member,
                photo: croppedDataUrl,
                focalX: focal?.focalX ?? 50,
                focalY: focal?.focalY ?? 25,
              });
            } else {
              commitChapterMutation(
                cropJob.chapterId,
                (ch) => ({
                  ...ch,
                  blocks: ch.blocks.map((b, i) => (i === cropJob.blockIdx ? { ...b, src: croppedDataUrl } : b)),
                }),
                'Cropped / adjusted figure'
              );
            }
            setCropJob(null);
          }}
        />
      )}

      {/* Print / PDF Export Container */}
      {printJob && (
        <div className="hidden print:block bg-white">
          {printJob.layout === 'two-up'
            ? (() => {
                const sheets = [];
                const isWhole = printJob.scope === 'issue' && printPages.length >= 2 && printPages[0]?.isCover;
                if (isWhole) {
                  sheets.push(
                    <div key="front-cover" className="print-sheet flex justify-center items-center" style={{ width: '277mm', height: '190mm', overflow: 'hidden' }}>
                      <div style={{ width: Math.round(ISSUE_PAGE_W * 0.65), height: Math.round(ISSUE_PAGE_H * 0.65), overflow: 'hidden' }}>
                        <div style={{ width: ISSUE_PAGE_W, height: ISSUE_PAGE_H, transform: 'scale(0.65)', transformOrigin: 'top left' }}>
                          {printPages[0].render(1, printPages.length, { singlePage: true })}
                        </div>
                      </div>
                    </div>
                  );
                }
                const startIdx = isWhole ? 1 : 0;
                const endIdx = isWhole ? printPages.length - 1 : printPages.length;
                for (let idx = startIdx; idx < endIdx; idx += 2) {
                  const l = printPages[idx];
                  const r = idx + 1 < endIdx ? printPages[idx + 1] : null;
                  sheets.push(
                    <div key={`sp-${idx}`} className="print-sheet flex justify-center items-start gap-0" style={{ width: '277mm', height: '190mm', overflow: 'hidden' }}>
                      <div style={{ width: Math.round(ISSUE_PAGE_W * 0.65), height: Math.round(ISSUE_PAGE_H * 0.65), overflow: 'hidden' }}>
                        <div style={{ width: ISSUE_PAGE_W, height: ISSUE_PAGE_H, transform: 'scale(0.65)', transformOrigin: 'top left' }}>
                          {l.render(idx + 1, printPages.length)}
                        </div>
                      </div>
                      {r && (
                        <div style={{ width: Math.round(ISSUE_PAGE_W * 0.65), height: Math.round(ISSUE_PAGE_H * 0.65), overflow: 'hidden' }}>
                          <div style={{ width: ISSUE_PAGE_W, height: ISSUE_PAGE_H, transform: 'scale(0.65)', transformOrigin: 'top left' }}>
                            {r.render(idx + 2, printPages.length)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }
                if (isWhole) {
                  const back = printPages[printPages.length - 1];
                  sheets.push(
                    <div key="back-cover" className="print-sheet flex justify-center items-center" style={{ width: '277mm', height: '190mm', overflow: 'hidden' }}>
                      <div style={{ width: Math.round(ISSUE_PAGE_W * 0.65), height: Math.round(ISSUE_PAGE_H * 0.65), overflow: 'hidden' }}>
                        <div style={{ width: ISSUE_PAGE_W, height: ISSUE_PAGE_H, transform: 'scale(0.65)', transformOrigin: 'top left' }}>
                          {back.render(printPages.length, printPages.length, { singlePage: true })}
                        </div>
                      </div>
                    </div>
                  );
                }
                return sheets;
              })()
            : printPages.map((p, idx) => (
                <div key={idx} className="print-sheet flex justify-center items-center" style={{ width: '100%' }}>
                  <div style={{ width: ISSUE_PAGE_W, height: ISSUE_PAGE_H }}>
                    {p.render(idx + 1, printPages.length, { singlePage: true })}
                  </div>
                </div>
              ))}
        </div>
      )}

      {/* ==================== 1.5s SKIPPABLE OPENING INTRO ==================== */}
      {showIntro && (
        <div
          className="print-hide fixed inset-0 z-[90] flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md text-white transition-opacity duration-500"
          onClick={() => setShowIntro(false)}
        >
          <div className="w-24 h-24 rounded-2xl bg-white p-2.5 shadow-2xl mb-4 animate-pulse">
            <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
          </div>
          <div className="text-xs font-bold uppercase tracking-[0.26em] text-orange-400">
            {COLLEGE_INFO.shortName || 'Dr. RVR NRI Institute of Technology'}
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight" style={{ fontFamily: "Cambria, Georgia, serif" }}>
            {magazine.name}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowIntro(false);
            }}
            className="mt-6 px-4 py-1.5 rounded-full border border-white/30 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            Skip Intro
          </button>
        </div>
      )}

      {/* ==================== SEARCH IN BOOK MODAL (Ctrl+F) ==================== */}
      {showSearchModal && (
        <div
          className="print-hide fixed inset-0 z-[85] bg-slate-950/55 backdrop-blur-xs flex items-start justify-center pt-16 p-4"
          onClick={() => setShowSearchModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-[#F26522] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search across all chapters (title, author, text)..."
                className="flex-1 text-sm outline-none bg-transparent"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-slate-400 hover:text-slate-700"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {searchQuery.trim().length < 2 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Type at least 2 characters to search {issueLayout.visibleChapters.length} chapters.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No matches found for &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.chapterId}
                    type="button"
                    onClick={() => {
                      jumpToPage(res.pageIndex);
                      setShowSearchModal(false);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-orange-50/70 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F26522]">
                        Chapter {res.chapterNum} · {res.department}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        Page {res.pageIndex}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">{res.chapterTitle}</div>
                    <div className="text-xs text-slate-600 mt-1 line-clamp-2">{res.snippet}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
