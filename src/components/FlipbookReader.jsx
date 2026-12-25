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
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Keyboard,
  List,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Pencil,
  Play,
  Presentation,
  RotateCcw,
  ScrollText,
  Share2,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { buildProjectPages, buildTocItems } from './BookPages';
import { CollegeHeaderBanner } from './CollegeHeaderBanner';
import { CollegeLogo } from './CollegeLogo';
import { FigureLightbox } from './FigureLightbox';
import {
  GoToPageModal,
  PdfExportModal,
  ShareModal,
  ShortcutsModal,
} from './ReaderModals';
import { COLLEGE_INFO } from '../data/college';
import {
  FOOTER_GAP_TOP,
  HEADER_GAP_BOTTOM,
  PAGE_HEIGHT,
  PAGE_PAD_BOTTOM,
  PAGE_PAD_TOP,
  PAGE_PAD_X,
  PAGE_WIDTH,
  buildContentBlocks,
  paginateBlocks,
  preloadBlockImageMetrics,
} from '../utils/paginator';
import { generateQrDataUrl } from '../utils/qr';
import { playPageTurnSound } from '../utils/sound';

const OVERLAY_BAR_HEIGHT = 56;
const SINGLE_PAGE_BREAKPOINT = 900;
const INTRO_SESSION_KEY = 'ai_innovation_intro_played_v1';

export function FlipbookReader({ project, customLogoSrc, onClose, onEdit, onUpdateProjectLogo }) {
  const readerRootRef = useRef(null);
  const stageRef = useRef(null);
  const bookContainerRef = useRef(null);
  const pageFlipRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const scrollPageRefs = useRef([]);
  const projectLogoInputRef = useRef(null);
  const headerMeasureRef = useRef(null);
  const footerMeasureRef = useRef(null);
  const hideChromeTimerRef = useRef(null);

  const [viewMode, setViewMode] = useState('flip'); // 'flip' | 'scroll'
  const [currentPage, setCurrentPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [theme, setTheme] = useState('dark'); // 'dark' | 'light'
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showToc, setShowToc] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showThumbs, setShowThumbs] = useState(false);
  const [lightboxFigure, setLightboxFigure] = useState(null);
  const [showShare, setShowShare] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showGoTo, setShowGoTo] = useState(false);
  const [printLayout, setPrintLayout] = useState(null); // null | 'single' | 'two-up'
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Play 1.5s executive intro only once per browser session
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return !sessionStorage.getItem(INTRO_SESSION_KEY);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!showIntro) return undefined;
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => setShowIntro(false), 1500);
    return () => window.clearTimeout(timer);
  }, [showIntro]);

  // Pre-generate QR code for cover & closing page
  useEffect(() => {
    const url = typeof window !== 'undefined' ? window.location.href : COLLEGE_INFO.websiteUrl;
    generateQrDataUrl(url, { width: 220 }).then(setQrDataUrl);
  }, []);

  // Viewport stage dimensions for exact full-screen scaling
  const [stageSize, setStageSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const [fontVersion, setFontVersion] = useState(0);
  const [paginatedResult, setPaginatedResult] = useState({ pages: [], sectionPages: {}, metrics: [] });

  const isSinglePage = stageSize.w < SINGLE_PAGE_BREAKPOINT;

  // Lock background page scroll while immersive reader is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Re-measure once webfonts finish loading
  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontVersion((v) => v + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Track exact viewport size via ResizeObserver (handles resize, zoom, fullscreen, toolbar toggles)
  useEffect(() => {
    const updateSize = () => {
      const el = readerRootRef.current;
      if (el) {
        setStageSize({ w: el.clientWidth, h: el.clientHeight });
      } else {
        setStageSize({ w: window.innerWidth, h: window.innerHeight });
      }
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

  // Build continuous document block stream (passes imageMetrics so wide screenshots get full-width rows)
  const [imageMetrics, setImageMetrics] = useState({});
  const rawBlocks = useMemo(() => buildContentBlocks(project), [project]);
  const contentBlocks = useMemo(() => buildContentBlocks(project, imageMetrics), [project, imageMetrics]);

  // Preload natural image dimensions for accurate pagination
  useEffect(() => {
    let active = true;
    preloadBlockImageMetrics(rawBlocks).then((metrics) => {
      if (active) setImageMetrics(metrics);
    });
    return () => {
      active = false;
    };
  }, [rawBlocks]);

  // Compute EXACT viewport-matched logical page width so the two-page spread fills
  // 100% WIDTH × 100% AVAILABLE HEIGHT on EVERY laptop, monitor, projector, or ultrawide!
  // Zero dark side gutters, zero top-bar overlap, zero bottom-bar overlap, zero stretching.
  const barsShown = !presentationMode && chromeVisible;
  const safeTop = barsShown ? OVERLAY_BAR_HEIGHT : 0;
  const safeBottom = 0;
  const availW = Math.max(240, stageSize.w);
  const availH = Math.max(240, stageSize.h - safeTop - safeBottom);

  const isCoverClosed = false;
  let logicalPageW = PAGE_WIDTH;
  let displayScale = 1;
  let displayPageW = PAGE_WIDTH;
  let displayPageH = PAGE_HEIGHT;

  if (isSinglePage) {
    // Mobile/tablet portrait: single page fills width cleanly
    const fitScale = Math.min(availW / PAGE_WIDTH, availH / PAGE_HEIGHT);
    displayScale = Number((fitScale * zoom).toFixed(4));
    displayPageW = Math.round(PAGE_WIDTH * displayScale);
    displayPageH = Math.round(PAGE_HEIGHT * displayScale);
  } else {
    // Desktop / laptop / projector: match spread aspect ratio EXACTLY to the screen!
    const baseScale = availH / PAGE_HEIGHT;
    const rawLogicalW = Math.round(availW / 2 / baseScale);
    logicalPageW = Math.max(580, Math.min(1150, rawLogicalW));
    const exactFit = Math.min(availW / (logicalPageW * 2), availH / PAGE_HEIGHT);
    displayScale = Number((exactFit * zoom).toFixed(4));
    displayPageW = Math.floor((availW / 2) * zoom);
    displayPageH = Math.floor(PAGE_HEIGHT * displayScale);
    // Keep StPageFlip page ratio strictly synchronized with logicalPageW / PAGE_HEIGHT
    if (zoom === 1) {
      displayPageW = Math.round(logicalPageW * displayScale);
    }
  }

  // Continuous-flow DOM pagination before paint (zero flicker, reflows cleanly to logicalPageW!)
  useLayoutEffect(() => {
    const headerH = headerMeasureRef.current?.getBoundingClientRect().height || 66;
    const footerH = footerMeasureRef.current?.getBoundingClientRect().height || 24;
    const contentWidth = logicalPageW - PAGE_PAD_X * 2;
    const maxHeight = Math.max(
      180,
      Math.floor(
        PAGE_HEIGHT -
          2 -
          PAGE_PAD_BOTTOM -
          11 -
          headerH -
          HEADER_GAP_BOTTOM -
          footerH -
          FOOTER_GAP_TOP -
          10
      )
    );

    const next = paginateBlocks(contentBlocks, {
      contentWidth,
      maxHeight,
      imageMetrics,
      startPageNumber: 5, // p.1 Poster, p.2 Title Page, p.3 Contents, p.4 At a Glance
    });
    setPaginatedResult(next);
    if (next.metrics?.length) {
      console.table(next.metrics);
    }
  }, [contentBlocks, customLogoSrc, imageMetrics, fontVersion, logicalPageW]);

  const triggerProjectLogoPicker = useCallback(() => {
    projectLogoInputRef.current?.click();
  }, []);

  const canUploadProjectLogo = Boolean(onUpdateProjectLogo) && !project.isTemplateGuide;

  const pages = useMemo(
    () =>
      buildProjectPages(project, customLogoSrc, {
        onUploadProjectLogo: canUploadProjectLogo ? triggerProjectLogoPicker : null,
        editMode: false,
        paginatedResult,
        onZoomFigure: setLightboxFigure,
        qrDataUrl,
        imageMetrics,
        pageWidth: logicalPageW,
      }),
    [
      project,
      customLogoSrc,
      canUploadProjectLogo,
      triggerProjectLogoPicker,
      paginatedResult,
      qrDataUrl,
      imageMetrics,
      logicalPageW,
    ]
  );

  const tocItems = useMemo(
    () => buildTocItems(pages, paginatedResult.sectionPages || {}, project),
    [pages, paginatedResult.sectionPages, project]
  );

  // Reset to Spread 1 when switching to a different project
  const prevProjectIdRef = useRef(project.id);
  useEffect(() => {
    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      setCurrentPage(0);
    }
  }, [project.id]);

  // Clamp currentPage if pagination shrinks page count
  useEffect(() => {
    if (currentPage >= pages.length && pages.length > 0) {
      setCurrentPage(Math.max(0, pages.length - 1));
    }
  }, [pages.length, currentPage]);

  // Initialize StPageFlip in two-page spread mode (`showCover: false` ALWAYS)
  useEffect(() => {
    if (viewMode !== 'flip' || pages.length === 0) return undefined;

    const el = bookContainerRef.current;
    if (!el) return undefined;

    const pageNodes = el.querySelectorAll('.flip-page');
    if (!pageNodes.length) return undefined;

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
        maxShadowOpacity: 0.5,
        showCover: false,
        mobileScrollSupport: true,
        usePortrait: isSinglePage,
        flippingTime: 720,
        drawShadow: true,
        autoSize: false,
        clickEventForward: false,
        useMouseEvents: true,
        showPageCorners: true,
        swipeDistance: 28,
      });

      instance.loadFromHTML(pageNodes);

      const safeStart = Math.min(currentPage, Math.max(0, pageNodes.length - 1));
      if (safeStart > 0) {
        try {
          instance.turnToPage(safeStart);
        } catch {
          // ignore
        }
      }

      instance.on('flip', (e) => {
        setCurrentPage(e.data);
        if (soundEnabledRef.current) playPageTurnSound();
      });

      pageFlipRef.current = instance;
    } catch (err) {
      console.error('Failed to initialize PageFlip:', err);
    }

    return () => {
      if (instance) {
        try {
          instance.destroy();
        } catch {
          // ignore
        }
      }
      pageFlipRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, pages.length, viewMode, displayPageW, displayPageH, isSinglePage]);

  // Keep sound toggle live inside flip handler without re-mounting StPageFlip
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Track active page while scrolling in Scroll View
  useEffect(() => {
    if (viewMode !== 'scroll') return undefined;
    const container = scrollContainerRef.current;
    if (!container) return undefined;

    const handleScroll = () => {
      const probeY = container.getBoundingClientRect().top + 140;
      let activeIdx = 0;
      scrollPageRefs.current.forEach((node, idx) => {
        if (!node) return;
        if (node.getBoundingClientRect().top <= probeY) activeIdx = idx;
      });
      setCurrentPage(activeIdx);
    };
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [viewMode, pages.length]);

  // Fullscreen auto-hide bars after 3 seconds of mouse inactivity
  const resetChromeTimer = useCallback(() => {
    if (presentationMode) return;
    setChromeVisible(true);
    window.clearTimeout(hideChromeTimerRef.current);
    if (isFullscreen) {
      hideChromeTimerRef.current = window.setTimeout(() => {
        setChromeVisible(false);
        setShowToc(false);
        setShowSettings(false);
      }, 3000);
    }
  }, [isFullscreen, presentationMode]);

  useEffect(() => {
    if (!isFullscreen || presentationMode) {
      if (!presentationMode) setChromeVisible(true);
      window.clearTimeout(hideChromeTimerRef.current);
      return undefined;
    }
    resetChromeTimer();
    const events = ['mousemove', 'pointermove', 'touchstart', 'keydown'];
    events.forEach((ev) => window.addEventListener(ev, resetChromeTimer, { passive: true }));
    return () => {
      window.clearTimeout(hideChromeTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetChromeTimer));
    };
  }, [isFullscreen, presentationMode, resetChromeTimer]);

  // Fullscreen API listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && readerRootRef.current) {
        await readerRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if denied
    }
  }, []);

  const handleJump = useCallback(
    (idx) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, idx));
      setShowToc(false);
      setCurrentPage(clamped);
      if (viewMode === 'flip') {
        pageFlipRef.current?.turnToPage(clamped);
      } else {
        scrollPageRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pages.length, viewMode]
  );

  const handlePrev = useCallback(() => {
    if (viewMode === 'flip') {
      pageFlipRef.current?.flipPrev();
    } else {
      handleJump(Math.max(0, currentPage - 1));
    }
  }, [viewMode, currentPage, handleJump]);

  const handleNext = useCallback(() => {
    if (viewMode === 'flip') {
      pageFlipRef.current?.flipNext();
    } else {
      handleJump(Math.min(pages.length - 1, currentPage + 1));
    }
  }, [viewMode, currentPage, pages.length, handleJump]);

  // Auto-play (loops every 12 seconds for exhibitions)
  useEffect(() => {
    if (!autoPlay || lightboxFigure) return undefined;
    const id = window.setInterval(() => {
      if (currentPage >= pages.length - 1) {
        handleJump(0);
      } else {
        handleNext();
      }
    }, 12000);
    return () => window.clearInterval(id);
  }, [autoPlay, lightboxFigure, currentPage, pages.length, handleNext, handleJump]);

  // Keyboard shortcuts (←/→, F fullscreen, P presentation, G go-to, S share, ? help, Esc)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (lightboxFigure) return; // Lightbox owns Escape/+/-

      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        if (showIntro) {
          setShowIntro(false);
        } else {
          handleNext();
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setPresentationMode((prev) => !prev);
      } else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setShowGoTo(true);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setShowShare(true);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (showShortcuts) setShowShortcuts(false);
        else if (showShare) setShowShare(false);
        else if (showPdfModal) setShowPdfModal(false);
        else if (showGoTo) setShowGoTo(false);
        else if (showToc) setShowToc(false);
        else if (showSettings) setShowSettings(false);
        else if (presentationMode) setPresentationMode(false);
        else if (!document.fullscreenElement) onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleNext,
    handlePrev,
    handleToggleFullscreen,
    lightboxFigure,
    onClose,
    presentationMode,
    showGoTo,
    showIntro,
    showPdfModal,
    showShare,
    showShortcuts,
    showSettings,
    showToc,
  ]);

  // High-quality PDF / Print Export
  const handleExportPdf = (layout) => {
    setShowPdfModal(false);
    setPrintLayout(layout);

    // Inject @page orientation rule cleanly for this print job
    const styleId = 'ai-innov-print-page-style';
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      layout === 'two-up'
        ? '@page { size: A4 landscape; margin: 6mm; }'
        : '@page { size: A4 portrait; margin: 6mm; }';

    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => setPrintLayout(null), 500);
    }, 350);
  };

  const pageCount = pages.length;
  const isAtStart = currentPage <= 0;
  const isAtEnd =
    viewMode === 'flip' && !isSinglePage
      ? currentPage >= pageCount - 2
      : currentPage >= pageCount - 1;

  const visiblePageLabel =
    viewMode === 'flip' && !isSinglePage && currentPage + 1 < pageCount
      ? `Pages ${currentPage + 1}–${currentPage + 2} of ${pageCount}`
      : `Page ${currentPage + 1} of ${pageCount}`;

  const progressPct =
    pageCount <= 1
      ? 100
      : Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (((viewMode === 'flip' && !isSinglePage
                ? Math.min(pageCount, currentPage + 2)
                : currentPage + 1) /
                pageCount) *
                100)
            )
          )
        );

  const isLightTheme = theme === 'light';
  const scrollScale = Number(
    (Math.min(1.45, Math.max(0.5, (stageSize.w - 40) / logicalPageW)) * zoom).toFixed(3)
  );
  const bookKey = `flip-${project.id}-${pages.length}-${displayPageW}x${displayPageH}-${isSinglePage ? 's' : 'd'}`;

  return (
    <div
      ref={readerRootRef}
      className={`fixed inset-0 z-50 w-screen overflow-hidden flex flex-col ${
        isLightTheme ? 'reader-theme-light text-slate-900' : 'reader-desk-backdrop text-white'
      }`}
      style={{ height: '100dvh' }}
    >
      {/* Hidden calibration probe for live header/footer pagination height */}
      <div
        aria-hidden="true"
        className="print-hide"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: `${logicalPageW}px`,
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
            width: `${logicalPageW - PAGE_PAD_X * 2}px`,
            paddingTop: '6px',
            borderTop: '1px solid #e2e8f0',
            fontSize: '9.5px',
          }}
        >
          Page 1 of 10
        </div>
      </div>

      {/* Inline project logo/cover uploader triggered from hover button */}
      <input
        ref={projectLogoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && onUpdateProjectLogo) onUpdateProjectLogo(project, f);
          e.target.value = '';
        }}
      />

      {/* ==================== 1.5s EXECUTIVE INTRO SPLASH ==================== */}
      {showIntro && (
        <div className="fixed inset-0 z-[80] reader-desk-backdrop flex flex-col items-center justify-center p-6 text-white">
          <div className="intro-fade-in flex flex-col items-center text-center max-w-md">
            <div className="w-28 rounded-xl bg-white p-2 shadow-2xl mb-5">
              <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
            </div>
            <div
              className="text-[11px] font-bold uppercase tracking-[0.24em]"
              style={{ color: '#F26522' }}
            >
              {COLLEGE_INFO.magazineTitle} · {COLLEGE_INFO.name}
            </div>
            <h1
              className="mt-2.5 text-2xl sm:text-3xl font-bold leading-tight text-white"
              style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
            >
              {project.title}
            </h1>
            <div className="mt-5 w-40 h-1 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: '100%',
                  background: 'linear-gradient(90deg, #F26522 0%, #0E7C7B 100%)',
                }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowIntro(false)}
            className="absolute bottom-8 px-4 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/20 text-slate-200 transition-colors"
          >
            Skip Intro →
          </button>
        </div>
      )}

      {/* ==================== TOP BAR (56px, crisp solid surface — never blurs college header) ==================== */}
      {!presentationMode && (
        <header
          className={`print-hide fixed inset-x-0 top-0 h-14 px-2.5 sm:px-5 border-b flex items-center justify-between gap-2 z-40 transition-opacity duration-300 ${
            isLightTheme
              ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
              : 'bg-[#0f172a] border-white/15 text-white shadow-md'
          } ${chromeVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 ${
                isLightTheme
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Back to Collection</span>
            </button>

            <h2 className="font-heading text-xs sm:text-sm font-bold truncate">
              {project.title}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Flip / Scroll Toggle */}
            <div
              className={`inline-flex items-center rounded-lg p-0.5 border ${
                isLightTheme ? 'bg-slate-100 border-slate-200' : 'bg-white/10 border-white/15'
              }`}
            >
              <button
                type="button"
                onClick={() => setViewMode('flip')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  viewMode === 'flip'
                    ? isLightTheme
                      ? 'bg-[#1F2A44] text-white'
                      : 'bg-white text-slate-900'
                    : isLightTheme
                    ? 'text-slate-600'
                    : 'text-slate-200'
                }`}
                title="Flipbook View"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Flip</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('scroll')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  viewMode === 'scroll'
                    ? isLightTheme
                      ? 'bg-[#1F2A44] text-white'
                      : 'bg-white text-slate-900'
                    : isLightTheme
                    ? 'text-slate-600'
                    : 'text-slate-200'
                }`}
                title="Scroll View"
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Scroll</span>
              </button>
            </div>

            {/* Pages Index */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowToc((p) => !p);
                  setShowSettings(false);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  isLightTheme
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                }`}
                title="Pages Index"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Pages</span>
              </button>
              {showToc && (
                <div className="absolute right-0 mt-2 w-60 max-h-[65vh] overflow-y-auto rounded-xl bg-slate-900/95 backdrop-blur-xl border border-white/15 shadow-2xl py-1.5 z-50 text-white">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sections
                  </div>
                  {tocItems.map((item) => (
                    <button
                      key={item.label + item.pageIndex}
                      type="button"
                      onClick={() => handleJump(item.pageIndex)}
                      className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-white/10 ${
                        currentPage === item.pageIndex ? 'bg-white/15 text-orange-300 font-semibold' : ''
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="text-[10px] text-teal-300 ml-2 tabular-nums">
                        p.{item.pageIndex + 1}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!project.isTemplateGuide && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(project)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#F26522] hover:opacity-90 transition-opacity"
                title="Edit project"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Edit</span>
              </button>
            )}

            {/* Zoom Controls */}
            <div
              className={`hidden md:flex items-center rounded-lg p-0.5 border ${
                isLightTheme ? 'bg-slate-100 border-slate-200' : 'bg-white/10 border-white/15'
              }`}
            >
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-md hover:bg-black/10"
                title="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10.5px] font-bold w-9 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-md hover:bg-black/10"
                title="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom !== 1 && (
                <button type="button" onClick={() => setZoom(1)} className="p-1.5 rounded-md" title="Reset zoom">
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Presentation Mode */}
            <button
              type="button"
              onClick={() => setPresentationMode(true)}
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                isLightTheme
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title="Presentation mode (P)"
            >
              <Presentation className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Present</span>
            </button>

            {/* Auto-Play toggle */}
            <button
              type="button"
              onClick={() => setAutoPlay((p) => !p)}
              className={`hidden sm:inline-flex p-1.5 rounded-lg border transition-colors ${
                autoPlay
                  ? 'bg-[#0E7C7B] border-teal-400 text-white'
                  : isLightTheme
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title={autoPlay ? 'Pause auto-play (12s)' : 'Start auto-play slideshow (12s per spread)'}
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>

            {/* Share & QR */}
            <button
              type="button"
              onClick={() => setShowShare(true)}
              className={`hidden sm:inline-flex p-1.5 rounded-lg border transition-colors ${
                isLightTheme
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title="Share / QR Code (S)"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>

            {/* Download PDF */}
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className={`inline-flex p-1.5 rounded-lg border transition-colors ${
                isLightTheme
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title="Download PDF / Print"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            {/* More Settings popover (Theme, Sound, Shortcuts) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSettings((p) => !p);
                  setShowToc(false);
                }}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isLightTheme
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                }`}
                title="Reader settings"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              {showSettings && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-slate-900/95 backdrop-blur-xl border border-white/15 shadow-2xl p-2 z-50 text-white space-y-1">
                  <button
                    type="button"
                    onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between hover:bg-white/10"
                  >
                    <span>{isLightTheme ? 'Dark Backdrop' : 'Paper White Theme'}</span>
                    {isLightTheme ? <Moon className="w-3.5 h-3.5 text-indigo-300" /> : <Sun className="w-3.5 h-3.5 text-amber-300" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between hover:bg-white/10"
                  >
                    <span>Page Turn Sound</span>
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-teal-300" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettings(false);
                      setShowShortcuts(true);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between hover:bg-white/10"
                  >
                    <span>Keyboard Shortcuts</span>
                    <Keyboard className="w-3.5 h-3.5 text-orange-300" />
                  </button>
                </div>
              )}
            </div>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className={`p-1.5 rounded-lg border transition-colors ${
                isLightTheme
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            {/* Close Book */}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
              title="Close flipbook"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Close</span>
            </button>
          </div>
        </header>
      )}

      {/* ==================== MAIN FULL-VIEWPORT STAGE ==================== */}
      {viewMode === 'flip' ? (
        <main
          ref={stageRef}
          className={`print-hide fixed inset-0 flex items-center justify-center ${
            zoom > 1 ? 'overflow-auto' : 'overflow-hidden'
          }`}
          style={{
            paddingTop: `${safeTop}px`,
            paddingBottom: `${safeBottom}px`,
          }}
          onClick={() => {
            if (showToc) setShowToc(false);
            if (showSettings) setShowSettings(false);
          }}
        >
          {/* Floating Edge Arrows (sleek compact buttons hugging viewport edge) */}
          {!presentationMode && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                disabled={isAtStart}
                aria-label="Previous page"
                className="reader-edge-btn hidden sm:flex fixed left-1.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full items-center justify-center text-white disabled:opacity-20 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                disabled={isAtEnd}
                aria-label="Next page"
                className="reader-edge-btn hidden sm:flex fixed right-1.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full items-center justify-center text-white disabled:opacity-20 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          {/* Book Shell: exact 100% width × 100% available height on EVERY screen */}
          <div
            className="reader-book-shell"
            style={{
              boxSizing: 'content-box',
              width: `${isSinglePage ? displayPageW : displayPageW * 2}px`,
              height: `${displayPageH}px`,
            }}
          >
            <div
              className="relative overflow-visible"
              style={{
                width: `${isSinglePage ? displayPageW : displayPageW * 2}px`,
                height: `${displayPageH}px`,
              }}
            >
              {!isSinglePage && !isCoverClosed && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 reader-spine-shadow z-20"
                />
              )}

              <div key={bookKey} ref={bookContainerRef} className="mx-auto">
                {pages.map((p, idx) => (
                  <div
                    key={`${project.id}-fp-${idx}`}
                    className="flip-page"
                    style={{
                      width: `${displayPageW}px`,
                      height: `${displayPageH}px`,
                    }}
                  >
                    <div className="flip-page-scaler">
                      <div
                        className="flip-page-scaler-inner"
                        style={{
                          width: `${logicalPageW}px`,
                          height: `${PAGE_HEIGHT}px`,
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
        /* ==================== SCROLL VIEW ==================== */
        <main
          ref={(el) => {
            stageRef.current = el;
            scrollContainerRef.current = el;
          }}
          onClick={() => {
            if (showToc) setShowToc(false);
            if (showSettings) setShowSettings(false);
          }}
          className={`print-hide fixed inset-0 overflow-y-auto px-4`}
          style={{
            paddingTop: `${OVERLAY_BAR_HEIGHT + 18}px`,
            paddingBottom: `${OVERLAY_BAR_HEIGHT + 24}px`,
          }}
        >
          <div className="mx-auto flex flex-col items-center gap-6">
            {pages.map((p, idx) => {
              const sw = Math.round(logicalPageW * scrollScale);
              const sh = Math.round(PAGE_HEIGHT * scrollScale);
              return (
                <section
                  key={`scroll-${project.id}-${idx}`}
                  ref={(node) => {
                    scrollPageRefs.current[idx] = node;
                  }}
                  className="scroll-view-page"
                  style={{ width: `${sw}px`, height: `${sh}px` }}
                >
                  <div
                    className="flip-page-scaler-inner"
                    style={{
                      width: `${logicalPageW}px`,
                      height: `${PAGE_HEIGHT}px`,
                      transform: `scale(${scrollScale})`,
                    }}
                  >
                    {p.render(idx + 1, pages.length, { singlePage: true })}
                  </div>
                </section>
              );
            })}
          </div>
        </main>
      )}

      {/* ==================== PRESENTATION MODE THIN PROGRESS LINE ==================== */}
      {presentationMode && (
        <>
          <div className="print-hide fixed inset-x-0 bottom-0 h-1 bg-white/10 z-50">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                background: 'linear-gradient(90deg, #F26522 0%, #0E7C7B 100%)',
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => setPresentationMode(false)}
            className="print-hide fixed top-3 right-3 z-50 opacity-0 hover:opacity-100 focus:opacity-100 px-3 py-1.5 rounded-full bg-slate-950/75 text-white text-xs font-semibold border border-white/20 transition-opacity"
          >
            Exit Presentation (Esc)
          </button>
        </>
      )}

      {/* ==================== BOTTOM TRANSLUCENT OVERLAY BAR (56px) + THUMBNAIL STRIP ==================== */}
      {!presentationMode && (
        <div
          className={`print-hide pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center pb-2 transition-opacity duration-300 ${
            chromeVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Hover Thumbnail Strip */}
          {showThumbs && (
            <div
              onMouseEnter={() => setShowThumbs(true)}
              onMouseLeave={() => setShowThumbs(false)}
              className="pointer-events-auto mx-auto mb-1.5 max-w-[92vw] px-3 py-2 rounded-xl bg-slate-950/92 backdrop-blur-xl border border-white/15 shadow-2xl flex items-center gap-2 overflow-x-auto"
            >
              {pages.map((p, idx) => {
                const isActive =
                  idx === currentPage ||
                  (viewMode === 'flip' && !isSinglePage && idx === currentPage + 1);
                return (
                  <button
                    key={`thumb-${idx}`}
                    type="button"
                    onClick={() => handleJump(idx)}
                    className={`shrink-0 px-2.5 py-2 rounded-lg text-left transition-all border min-w-[78px] ${
                      isActive
                        ? 'bg-[#F26522] border-orange-300 text-white shadow'
                        : 'bg-white/10 hover:bg-white/20 border-white/15 text-slate-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold tabular-nums">p.{idx + 1}</div>
                    <div className="text-[9px] truncate opacity-90 max-w-[82px]">{p.label}</div>
                  </button>
                );
              })}
            </div>
          )}

          <footer
            onMouseEnter={() => setShowThumbs(true)}
            onMouseLeave={() => setShowThumbs(false)}
            className={`pointer-events-auto h-10 px-3 sm:px-4 rounded-full border shadow-xl flex items-center justify-center gap-2.5 sm:gap-4 ${
              isLightTheme
                ? 'border-slate-300 text-slate-900'
                : 'border-white/25 text-white'
            }`}
            style={{
              backgroundColor: isLightTheme ? 'rgba(255, 255, 255, 0.96)' : 'rgba(15, 23, 42, 0.94)',
            }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleJump(0)}
                disabled={isAtStart}
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-30"
                title="First page"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handlePrev}
                disabled={isAtStart}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-30 ${
                  isLightTheme
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                    : 'bg-white/12 hover:bg-white/22 border-white/15 text-white'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
            </div>

            <div className="flex flex-col items-center gap-0.5 min-w-[130px] w-[170px] sm:w-[220px]">
              <div className="w-full flex items-center justify-between text-[11px] font-semibold tabular-nums">
                <button
                  type="button"
                  onClick={() => setShowGoTo(true)}
                  className="hover:underline"
                  title="Click to jump to a page (G)"
                >
                  {visiblePageLabel}
                </button>
                <span style={{ color: isLightTheme ? '#0E7C7B' : '#5eead4' }} className="text-[10px]">
                  {progressPct}%
                </span>
              </div>
              <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLightTheme ? 'bg-slate-300' : 'bg-white/15'}`}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, #F26522 0%, #0E7C7B 100%)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleNext}
                disabled={isAtEnd}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-xs font-semibold disabled:opacity-30 shadow-sm"
                style={{ backgroundColor: '#F26522' }}
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleJump(pages.length - 1)}
                disabled={currentPage >= pageCount - 1}
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-30"
                title="Last page"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </footer>
        </div>
      )}

      {/* ==================== HIDDEN PRINT / PDF EXPORT CONTAINER ==================== */}
      {printLayout && (
        <div className="hidden print:block bg-white text-black">
          {printLayout === 'two-up'
            ? Array.from({ length: Math.ceil(pages.length / 2) }, (_, sIdx) => {
                const left = pages[sIdx * 2];
                const right = pages[sIdx * 2 + 1];
                return (
                  <div
                    key={`print-spread-${sIdx}`}
                    className="print-sheet flex items-center justify-center gap-2"
                    style={{ width: '100%', padding: '4px 0' }}
                  >
                    <div
                      style={{
                        width: `${Math.round(logicalPageW * 0.65)}px`,
                        height: `${Math.round(PAGE_HEIGHT * 0.65)}px`,
                        overflow: 'hidden',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ width: logicalPageW, height: PAGE_HEIGHT, transform: 'scale(0.65)', transformOrigin: 'top left' }}>
                        {left.render(sIdx * 2 + 1, pages.length)}
                      </div>
                    </div>
                    {right && (
                      <div
                        style={{
                          width: `${Math.round(logicalPageW * 0.65)}px`,
                          height: `${Math.round(PAGE_HEIGHT * 0.65)}px`,
                          overflow: 'hidden',
                          border: '1px solid #cbd5e1',
                        }}
                      >
                        <div style={{ width: logicalPageW, height: PAGE_HEIGHT, transform: 'scale(0.65)', transformOrigin: 'top left' }}>
                          {right.render(sIdx * 2 + 2, pages.length)}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            : pages.map((p, idx) => (
                <div
                  key={`print-page-${idx}`}
                  className="print-sheet flex items-center justify-center"
                >
                  <div
                    style={{
                      width: `${logicalPageW}px`,
                      height: `${PAGE_HEIGHT}px`,
                      overflow: 'hidden',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    {p.render(idx + 1, pages.length, { singlePage: true })}
                  </div>
                </div>
              ))}
        </div>
      )}

      {/* ==================== MODALS & LIGHTBOX ==================== */}
      {lightboxFigure && (
        <FigureLightbox figure={lightboxFigure} onClose={() => setLightboxFigure(null)} />
      )}
      {showShare && <ShareModal project={project} onClose={() => setShowShare(false)} />}
      {showPdfModal && (
        <PdfExportModal
          project={project}
          totalPages={pages.length}
          onExport={handleExportPdf}
          onClose={() => setShowPdfModal(false)}
        />
      )}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      {showGoTo && (
        <GoToPageModal
          totalPages={pages.length}
          currentPage={currentPage}
          onGo={handleJump}
          onClose={() => setShowGoTo(false)}
        />
      )}
    </div>
  );
}
