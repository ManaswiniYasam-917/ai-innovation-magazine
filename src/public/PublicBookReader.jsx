import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageFlip } from 'page-flip';
import { Volume2, VolumeX, X } from 'lucide-react';
import { CollegeHeaderBanner, OrangeTemplateCurve, OverlayCollegeHeader } from '../components/CollegeHeaderBanner';
import { CollegeLogo } from '../components/CollegeLogo';
import { LeadershipPageContent } from '../components/LeadershipPages';
import { PublicBlockRenderer } from './PublicBlockRenderer';
import { COLLEGE_INFO } from '../data/college';
import { createDefaultLeadership } from '../data/leadership';
import { DEFAULT_BACK_COVER, DEFAULT_FRONT_COVER, formatIssueLabel, getDepartmentColor } from '../data/magazines';
import { playPageTurnSound, unlockPageTurnAudio } from '../utils/sound';
import { generateQrSvg } from '../utils/qr';
import { buildMagazinePublicUrl, resolveBaseUrlForQr } from '../utils/publicUrl';

const PAGE_W = 620;
const PAGE_H = 812;
const PAD_X = 32;
// Actual inner content budget inside 620x812 page after compact CollegeHeaderBanner (~100px), footer (~26px), bottom OrangeTemplateCurve (~11px), paddings (~14px)
const BODY_H_BUDGET = 656;

const HEADING_FONT = "Cambria, Georgia, 'Times New Roman', serif";
const BODY_FONT = 'Arial, Helvetica, sans-serif';

function createPublicMeasureBox() {
  if (typeof document === 'undefined') return null;
  let box = document.getElementById('__pub_mag_measure');
  if (!box) {
    box = document.createElement('div');
    box.id = '__pub_mag_measure';
    box.style.position = 'fixed';
    box.style.left = '-99999px';
    box.style.top = '0';
    box.style.width = `${PAGE_W - PAD_X * 2}px`;
    box.style.visibility = 'hidden';
    box.style.pointerEvents = 'none';
    box.style.fontFamily = BODY_FONT;
    document.body.appendChild(box);
  }
  return box;
}

function measureBlockDomHeight(block, box) {
  if (!block) return 0;
  if (!box) return 44;

  const el = document.createElement('div');
  el.style.boxSizing = 'border-box';
  el.style.width = '100%';

  if (block.type === 'chapterOpener') {
    const h = document.createElement('div');
    h.style.marginBottom = '12px';
    h.style.paddingBottom = '10px';
    h.style.borderBottom = '1px solid #e2e8f0';
    const titleEl = document.createElement('div');
    titleEl.textContent = block.title || '';
    titleEl.style.fontFamily = HEADING_FONT;
    titleEl.style.fontWeight = '700';
    titleEl.style.fontSize = '22px';
    titleEl.style.lineHeight = '1.25';
    titleEl.style.marginTop = '36px';
    h.appendChild(titleEl);
    if (block.author) {
      const a = document.createElement('div');
      a.textContent = `By: ${block.author}${block.rollNo ? ` (${block.rollNo})` : ''}`;
      a.style.fontSize = '10.5px';
      a.style.marginTop = '6px';
      h.appendChild(a);
    }
    el.appendChild(h);
    box.innerHTML = '';
    box.appendChild(el);
    let total = Math.ceil(el.getBoundingClientRect().height);
    if (block.coverSrc) total += 358;
    if (block.atAGlance) {
      const filled = ['problem', 'solution', 'technology', 'users'].filter((k) =>
        Boolean(String(block.atAGlance[k] || '').trim())
      ).length;
      if (filled > 0) total += Math.ceil(filled / 2) * 30 + 10;
    }
    return total;
  }

  if (block.type === 'heading') {
    el.style.marginTop = '14px';
    el.style.marginBottom = '8px';
    const h3 = document.createElement('div');
    h3.textContent = block.title || '';
    h3.style.fontFamily = HEADING_FONT;
    h3.style.fontWeight = '700';
    h3.style.fontSize = '16.5px';
    h3.style.lineHeight = '1.25';
    h3.style.textTransform = 'uppercase';
    el.appendChild(h3);
    if (block.subtitle) {
      const sub = document.createElement('div');
      sub.textContent = block.subtitle;
      sub.style.fontSize = '9.5px';
      sub.style.marginTop = '2px';
      el.appendChild(sub);
    }
    const rule = document.createElement('div');
    rule.style.height = '2.5px';
    rule.style.marginTop = '4px';
    el.appendChild(rule);
  } else if (block.type === 'subheading') {
    el.style.marginTop = '10px';
    el.style.marginBottom = '6px';
    el.style.paddingLeft = '8px';
    el.style.fontFamily = HEADING_FONT;
    el.style.fontWeight = '700';
    el.style.fontSize = '13.5px';
    el.textContent = block.text || '';
  } else if (block.type === 'label') {
    el.style.margin = '6px 0';
    el.style.fontSize = '11px';
    el.style.fontWeight = '700';
    el.textContent = block.text || '';
  } else if (block.type === 'arrow') {
    return 44;
  } else if (block.type === 'divider') {
    return 25;
  } else if (block.type === 'pullQuote') {
    el.style.margin = '10px 0';
    el.style.padding = '8px 14px';
    el.style.fontFamily = HEADING_FONT;
    el.style.fontStyle = 'italic';
    el.style.fontSize = '12px';
    el.textContent = `"${block.text || ''}"`;
  } else if (block.type === 'flowFigure') {
    const imgs = (block.steps || []).filter((s) => s.type === 'figure').length;
    const arrs = (block.steps || []).filter((s) => s.type === 'arrow').length;
    const lbls = (block.steps || []).filter((s) => s.type === 'label').length;
    return block.layout === 'horizontal'
      ? 250
      : imgs * 246 + arrs * 38 + lbls * 22 + (block.caption ? 30 : 18);
  } else if (block.type === 'figure') {
    let capH = 0;
    if (block.caption) {
      el.style.fontSize = '10px';
      el.style.fontStyle = 'italic';
      el.textContent = block.caption;
      box.innerHTML = '';
      box.appendChild(el);
      capH = Math.ceil(el.getBoundingClientRect().height) + 6;
    }
    return Math.min(BODY_H_BUDGET - 12, 310 + capH + 26);
  } else if (block.type === 'table') {
    const rows = (block.richRows || block.rows || []).length + 1;
    return Math.min(430, rows * 32 + 26);
  } else if (block.type === 'listItem') {
    el.style.display = 'flex';
    el.style.gap = '8px';
    el.style.marginBottom = '6px';
    el.style.paddingLeft = `${(block.level || 0) * 14}px`;
    el.style.fontSize = '11.2px';
    el.style.lineHeight = '1.52';
    el.innerHTML = `<span>•</span><span></span>`;
    el.lastChild.textContent = block.text || '';
  } else if (block.type === 'paragraph') {
    el.style.marginBottom = '8px';
    el.style.fontSize = '11.2px';
    el.style.lineHeight = '1.56';
    el.style.textAlign = block.align === 'center' ? 'center' : block.align === 'right' ? 'right' : 'justify';
    el.textContent = block.text || '';
  } else {
    return 36;
  }

  box.innerHTML = '';
  box.appendChild(el);
  // Include vertical margins via wrapper
  const style = window.getComputedStyle(el);
  const mt = parseFloat(style.marginTop) || 0;
  const mb = parseFloat(style.marginBottom) || 0;
  return Math.ceil(el.getBoundingClientRect().height + mt + mb);
}

/**
 * Binary-search word boundary split using real DOM measurement so EVERY line
 * that fits on the current page is filled without wasting a single line!
 */
function splitParagraphToFitDom(block, remainingPx, box) {
  const plain = String(block.text || '').trim();
  if (!plain || remainingPx < 36 || !box) return null;

  const words = plain.split(/\s+/);
  if (words.length < 8) return null;

  let lo = 3;
  let hi = words.length - 3;
  let best = -1;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = words.slice(0, mid).join(' ');
    const h = measureBlockDomHeight({ ...block, text: candidate }, box);
    if (h <= remainingPx) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best < 3) return null;
  const headText = words.slice(0, best).join(' ').trim();
  const tailText = words.slice(best).join(' ').trim();
  if (!headText || !tailText) return null;

  return {
    head: { ...block, id: `${block.id || 'p'}-a`, text: headText, html: undefined },
    tail: { ...block, id: `${block.id || 'p'}-b`, text: tailText, html: undefined },
  };
}

/**
 * Splits a tall multi-step flowFigure between steps (after a figure or arrow,
 * never separating a label from its diagram) when it exceeds remaining space.
 */
function splitFlowFigureAtStep(block, remainingPx) {
  const steps = block.steps || [];
  if (steps.length < 3 || block.layout === 'horizontal') return null;

  // Find a valid split index (immediately after an arrow, or after a figure if followed by label/figure)
  let accH = 18;
  let splitAfter = -1;
  for (let i = 0; i < steps.length - 1; i++) {
    const s = steps[i];
    accH += s.type === 'figure' ? 246 : s.type === 'arrow' ? 38 : 22;
    if (accH > remainingPx) break;
    if (s.type === 'arrow' || (s.type === 'figure' && steps[i + 1]?.type !== 'arrow')) {
      splitAfter = i;
    }
  }
  if (splitAfter < 0) return null;

  return {
    head: {
      ...block,
      id: `${block.id || 'ff'}-a`,
      steps: steps.slice(0, splitAfter + 1),
      caption: '',
    },
    tail: {
      ...block,
      id: `${block.id || 'ff'}-b`,
      steps: steps.slice(splitAfter + 1),
    },
  };
}

function findFirstFigureSrc(chapter) {
  if (Array.isArray(chapter.sections)) {
    for (const sec of chapter.sections) {
      if (sec.visible === false) continue;
      for (const blk of sec.blocks || []) {
        if (blk.type === 'figure' && blk.src) return blk.src;
      }
    }
  }
  if (Array.isArray(chapter.blocks)) {
    for (const blk of chapter.blocks) {
      if (blk.type === 'figure' && blk.src) return blk.src;
    }
  }
  return '';
}

function paginateChapterBlocks(chapter, chapterNumber, options = {}) {
  const {
    sciencePrint = false,
    columns = 2,
    showPullQuotes = true,
  } = options;
  const effectiveCols = sciencePrint ? Math.max(1, Math.min(3, Number(columns) || 2)) : 1;
  const posterSrc = chapter.coverLogo || chapter.thumbnail || findFirstFigureSrc(chapter) || '';
  const queue = [];
  queue.push({
    type: 'chapterOpener',
    chapterNumber,
    title: chapter.title,
    summary: chapter.summary || '',
    kicker: chapter.kicker || '',
    author: chapter.author,
    authorPhoto: chapter.authorPhoto,
    rollNo: chapter.rollNo,
    department: chapter.department,
    coverSrc: posterSrc,
    atAGlance: chapter.atAGlance,
  });

  // Skip the first duplicate occurrence of posterSrc so the poster appears ONCE ONLY right below the main heading
  let posterSkipped = false;
  let firstParaMarked = false;
  let figCounter = 0;
  const pushBlock = (b) => {
    if (!posterSkipped && posterSrc && b.type === 'figure' && b.src === posterSrc) {
      posterSkipped = true;
      return;
    }
    if (!showPullQuotes && b.type === 'pullQuote') return;
    const enriched = { ...b, department: chapter.department };
    if (b.type === 'paragraph' && !firstParaMarked && String(b.text || '').trim().length > 40) {
      enriched.isDropCap = true;
      firstParaMarked = true;
    }
    if (b.type === 'figure') {
      figCounter += 1;
      enriched.figNum = figCounter;
    }
    queue.push(enriched);
  };

  if (Array.isArray(chapter.sections) && chapter.sections.length > 0) {
    chapter.sections.forEach((sec) => {
      if (sec.visible === false) return;
      queue.push({
        type: 'heading',
        title: sec.title,
        subtitle: sec.subtitle || '',
        department: chapter.department,
      });
      (sec.blocks || []).forEach(pushBlock);
    });
  } else if (Array.isArray(chapter.blocks) && chapter.blocks.length > 0) {
    chapter.blocks.forEach(pushBlock);
  }

  // Optional Science Print Style pullQuote & sidebarBox injection if defined on chapter
  if (sciencePrint && showPullQuotes && chapter.pullQuote?.trim() && !queue.some((b) => b.type === 'pullQuote')) {
    const insertAt = Math.min(queue.length, 4);
    queue.splice(insertAt, 0, {
      id: `pq-${chapter.id}`,
      type: 'pullQuote',
      text: chapter.pullQuote.trim(),
      department: chapter.department,
    });
  }
  if (sciencePrint && chapter.sidebarBox?.bullets?.length) {
    const insertAt = Math.min(queue.length, 6);
    queue.splice(insertAt, 0, {
      id: `sb-${chapter.id}`,
      type: 'sidebarBox',
      title: chapter.sidebarBox.title || 'In brief',
      bullets: chapter.sidebarBox.bullets,
      department: chapter.department,
    });
  }

  const pageBudget = sciencePrint ? Math.round(BODY_H_BUDGET * effectiveCols * 0.94) : BODY_H_BUDGET;
  const colWidthRatio = effectiveCols > 1 ? 1 / effectiveCols : 1;
  const measureHeight = (blk, box) => {
    const rawH = measureBlockDomHeight(blk, box);
    if (!sciencePrint || effectiveCols === 1) return rawH;
    const spansAll =
      blk.type === 'chapterOpener' ||
      blk.type === 'pullQuote' ||
      ((blk.type === 'figure' || blk.type === 'flowFigure') && blk.size !== 'column');
    if (spansAll) return rawH * effectiveCols;
    // Column-width text takes more lines in narrower column, but uses 1 column of budget
    if (blk.type === 'paragraph' || blk.type === 'listItem') {
      return Math.ceil(rawH * (effectiveCols === 3 ? 1.06 : 1.02) / colWidthRatio);
    }
    return rawH;
  };

  const pages = [];
  let cur = [];
  let used = 0;
  const box = createPublicMeasureBox();

  // Continuous-flow DOM-measured pagination with word-level paragraph splitting & flowFigure step splitting
  const pending = [...queue];
  while (pending.length > 0) {
    const blk = pending[0];
    const h = measureHeight(blk, box);
    const remaining = pageBudget - used;

    // 1. Orphan control: keep heading with at least 2 lines (~46px) of following content
    const isHeading = blk.type === 'heading' || blk.type === 'subheading';
    const nextMinH = isHeading && pending[1] ? Math.min(48, measureHeight(pending[1], box)) : 0;

    if (h + nextMinH <= remaining) {
      cur.push(pending.shift());
      used += h;
      continue;
    }

    // 2. If a long paragraph doesn't fit, SPLIT it word-by-word via DOM measurement so zero lines are wasted
    if (blk.type === 'paragraph' && remaining >= 38) {
      const split = splitParagraphToFitDom(blk, Math.floor(remaining / (effectiveCols > 1 ? effectiveCols : 1)), box);
      if (split) {
        cur.push(split.head);
        pending[0] = split.tail;
        pages.push(cur);
        cur = [];
        used = 0;
        continue;
      }
    }

    // 3. If a multi-step flowFigure (Conceptual Model) doesn't fit whole, split between steps
    if (blk.type === 'flowFigure' && remaining >= 285) {
      const ffSplit = splitFlowFigureAtStep(blk, Math.floor(remaining / (effectiveCols > 1 ? effectiveCols : 1)));
      if (ffSplit) {
        cur.push(ffSplit.head);
        pending[0] = ffSplit.tail;
        pages.push(cur);
        cur = [];
        used = 0;
        continue;
      }
    }

    // 4. If a tall figure / table doesn't fit, pull following text UP to fill remaining lines first
    if ((blk.type === 'figure' || blk.type === 'flowFigure' || blk.type === 'table') && cur.length > 0 && remaining >= 48) {
      const textFillIdx = pending.findIndex(
        (cand, idx) => idx > 0 && (cand.type === 'paragraph' || cand.type === 'listItem' || cand.type === 'pullQuote')
      );
      if (textFillIdx > 0 && textFillIdx <= 4) {
        const cand = pending[textFillIdx];
        const candH = measureHeight(cand, box);
        if (candH <= remaining) {
          cur.push(cand);
          used += candH;
          pending.splice(textFillIdx, 1);
          continue;
        }
        if (cand.type === 'paragraph') {
          const split = splitParagraphToFitDom(cand, Math.floor(remaining / (effectiveCols > 1 ? effectiveCols : 1)), box);
          if (split) {
            cur.push(split.head);
            pending[textFillIdx] = split.tail;
            pages.push(cur);
            cur = [];
            used = 0;
            continue;
          }
        }
      }
    }

    // 5. Move to next page (never discard any block!)
    if (cur.length > 0) {
      pages.push(cur);
      cur = [];
      used = 0;
    } else {
      // Single block taller than a whole page — split flowFigure if possible, otherwise place alone
      if (blk.type === 'flowFigure') {
        const ffSplit = splitFlowFigureAtStep(blk, BODY_H_BUDGET);
        if (ffSplit) {
          cur.push(ffSplit.head);
          pending[0] = ffSplit.tail;
          pages.push(cur);
          cur = [];
          used = 0;
          continue;
        }
      }
      cur.push(pending.shift());
      pages.push(cur);
      cur = [];
      used = 0;
    }
  }

  if (cur.length > 0) pages.push(cur);
  return pages;
}

function PublicPageShell({
  customLogoSrc,
  accent,
  issueStamp,
  footerChapter,
  pageNumber,
  totalPages,
  sideTab,
  sciencePrint = false,
  department = '',
  showSideRail = false,
  children,
}) {
  const isLeftPage = Number(pageNumber) % 2 === 1;
  const tabColor = sciencePrint && department ? getDepartmentColor(department) : accent;
  const outerPad = sciencePrint ? (showSideRail ? 58 : 42) : PAD_X;
  const innerPad = sciencePrint ? 52 : PAD_X;
  const padLeft = isLeftPage ? outerPad : innerPad;
  const padRight = isLeftPage ? innerPad : outerPad;

  return (
    <div
      className="flip-page-content relative bg-white flex flex-col justify-between overflow-hidden"
      style={{ width: `${PAGE_W}px`, height: `${PAGE_H}px` }}
    >
      {sideTab && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-30 flex items-center justify-center"
          style={{
            top: 96,
            [isLeftPage ? 'left' : 'right']: 0,
            width: 18,
            padding: '10px 0',
            backgroundColor: tabColor,
            color: '#FFFFFF',
          }}
        >
          <span
            className="font-bold uppercase tracking-[0.18em] whitespace-nowrap"
            style={{
              fontSize: 8.5,
              writingMode: 'vertical-rl',
              transform: isLeftPage ? 'rotate(180deg)' : 'none',
            }}
          >
            {String(sideTab).slice(0, 16)}
          </span>
        </div>
      )}
      <div className="shrink-0 w-full bg-white">
        <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
        {sciencePrint && (
          <div
            className="border-b border-slate-300 py-1 flex items-center justify-between text-[8.5px] uppercase tracking-[0.14em] text-slate-600"
            style={{ paddingLeft: `${padLeft}px`, paddingRight: `${padRight}px` }}
          >
            {isLeftPage ? (
              <>
                <span className="font-bold text-[#1F2A44]">Page {pageNumber}</span>
                <span>{issueStamp}</span>
              </>
            ) : (
              <>
                <span className="truncate max-w-[380px]">{footerChapter || issueStamp}</span>
                <span className="font-bold text-[#1F2A44]">Page {pageNumber}</span>
              </>
            )}
          </div>
        )}
      </div>
      <div
        className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden"
        style={{ paddingLeft: `${padLeft}px`, paddingRight: `${padRight}px`, paddingTop: '8px', paddingBottom: '6px' }}
      >
        <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
        <div className="shrink-0 pt-1.5 border-t border-slate-200 flex items-center justify-between text-[8.8px] text-slate-500">
          {sciencePrint ? (
            <>
              <span className="font-bold uppercase tracking-wider" style={{ color: tabColor }}>
                {department || 'Research'}
              </span>
              <span className="uppercase tracking-[0.14em] text-slate-400">
                rvrnriuniversity.edu.in
              </span>
            </>
          ) : isLeftPage ? (
            <>
              <span className="font-bold text-slate-800">
                Page {pageNumber} of {totalPages}
              </span>
              <span className="truncate max-w-[360px] uppercase tracking-[0.12em]">
                {issueStamp} {footerChapter ? `· ${footerChapter}` : ''}
              </span>
            </>
          ) : (
            <>
              <span className="truncate max-w-[360px] uppercase tracking-[0.12em]">
                {issueStamp} {footerChapter ? `· ${footerChapter}` : ''}
              </span>
              <span className="font-bold text-slate-800">
                Page {pageNumber} of {totalPages}
              </span>
            </>
          )}
        </div>
      </div>
      <div className="shrink-0 w-full bg-white">
        <OrangeTemplateCurve compact position="bottom" />
      </div>
    </div>
  );
}

export function PublicBookReader({
  magazine,
  chapters = [],
  settings = {},
  isPreview = false,
  initialChapterId = null,
  updatedToast = false,
  onClose,
}) {
  const rootRef = useRef(null);
  const bookRef = useRef(null);
  const pageFlipRef = useRef(null);
  const hideTimerRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [lightbox, setLightbox] = useState(null);
  const [qrSvg, setQrSvg] = useState('');
  const [hoverSide, setHoverSide] = useState(null); // 'prev' | 'next' | null
  const [stageSize, setStageSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1600,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const soundRef = useRef(soundEnabled);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  const accent = magazine.accentColor || settings.accentColor || '#F26522';
  const customLogoSrc = settings.customLogoSrc || '';
  const allowTextCopy = magazine.allowTextCopy !== false;
  const protectImages = Boolean(magazine.protectImages);
  const issueLabel = formatIssueLabel(magazine);
  const issueStamp = `${String(magazine.name || 'AI INNOVATION').toUpperCase()} · ${String(magazine.month || 'JANUARY').toUpperCase()} ${magazine.year || ''}`;
  const publicBase = resolveBaseUrlForQr(settings);
  const publicIssueUrl = buildMagazinePublicUrl(publicBase, magazine, {
    mode: magazine.issuePageEnabled ? 'issue' : 'read',
  });

  useEffect(() => {
    generateQrSvg(publicIssueUrl, { width: 160 }).then((svg) => svg && setQrSvg(svg));
  }, [publicIssueUrl]);

  const wakeChrome = useCallback(() => {
    setChromeVisible(true);
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setChromeVisible(false);
    }, 3000);
  }, []);

  useEffect(() => {
    wakeChrome();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(hideTimerRef.current);
      document.body.style.overflow = prevOverflow;
    };
  }, [wakeChrome]);

  useEffect(() => {
    const onResize = () => {
      setStageSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Build pages array
  const pages = useMemo(() => {
    const inner = [];

    // 1 & 2. HIGHER OFFICIALS / LEADERSHIP PAGES (exact previous layout, untouched)
    const allLeadership =
      Array.isArray(magazine.leadership) && magazine.leadership.length > 0
        ? magazine.leadership
        : createDefaultLeadership(magazine.department || 'CSE-AIML');
    const leadershipPage1 = allLeadership.filter(
      (m) => m.page === 1 || m.role === 'chairman' || m.role === 'vc'
    );
    const leadershipPage2 = allLeadership.filter(
      (m) => m.page === 2 || !['chairman', 'vc'].includes(m.role)
    );

    inner.push({
      label: 'Our Leadership',
      render: (n, t) => (
        <PublicPageShell
          customLogoSrc={customLogoSrc}
          accent={accent}
          issueStamp={`LEADERSHIP  ·  ${issueStamp}`}
          footerChapter=""
          pageNumber={n}
          totalPages={t}
          sideTab="LEADERSHIP"
        >
          <LeadershipPageContent
            pageNum={1}
            kicker="OUR LEADERSHIP"
            title={magazine.leadershipPage1Title || 'Guiding Our Innovators'}
            members={leadershipPage1}
            accentColor={accent}
            editMode={false}
          />
        </PublicPageShell>
      ),
    });

    inner.push({
      label: 'Academic Leadership',
      render: (n, t) => (
        <PublicPageShell
          customLogoSrc={customLogoSrc}
          accent={accent}
          issueStamp={`LEADERSHIP  ·  ${issueStamp}`}
          footerChapter=""
          pageNumber={n}
          totalPages={t}
          sideTab="LEADERSHIP"
        >
          <LeadershipPageContent
            pageNum={2}
            kicker="ACADEMIC LEADERSHIP"
            title={magazine.leadershipPage2Title || 'Messages from the Management'}
            members={leadershipPage2}
            accentColor={accent}
            editMode={false}
          />
        </PublicPageShell>
      ),
    });

    // Optional Editor's Note before Contents
    const hasEditorNote = Boolean(magazine.editorNote?.trim());
    if (hasEditorNote) {
      inner.push({
        label: "Editor's Note",
        render: (n, t) => (
          <PublicPageShell
            customLogoSrc={customLogoSrc}
            accent={accent}
            issueStamp={issueStamp}
            footerChapter="From the Editor"
            pageNumber={n}
            totalPages={t}
            sideTab="UP FRONT"
          >
            <div className="pt-2">
              <div className="text-[9.5px] font-bold uppercase tracking-[0.18em]" style={{ color: accent }}>
                From the Editor
              </div>
              <h2 className="font-bold text-[30px] text-slate-900 mt-1 mb-4" style={{ fontFamily: "Cambria, Georgia, serif" }}>
                Editor&apos;s Note
              </h2>
              <div className="whitespace-pre-line text-[12px] leading-[1.68] text-slate-800 text-justify">
                {magazine.editorNote}
              </div>
              {magazine.editorSignatureName && (
                <div className="mt-6 pt-3 border-t border-slate-200">
                  <div className="font-bold italic text-[13px]" style={{ color: '#1F2A44' }}>
                    {magazine.editorSignatureName}
                  </div>
                  {magazine.editorSignatureDesignation && (
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">
                      {magazine.editorSignatureDesignation}
                    </div>
                  )}
                </div>
              )}
            </div>
          </PublicPageShell>
        ),
      });
    }

    // 3. Chapters pagination & start pages (Chapter 1 begins on Inner Page 4!)
    const chapterPagesList = [];
    const tocEntries = [];
    let runningPage = inner.length + 2; // +1 for Contents page itself

    const isSciencePrint = magazine.layoutStyle === 'science_print';
    const scienceCols = Math.max(1, Math.min(3, Number(magazine.scienceColumns) || 2));
    const scienceFontSize = Number(magazine.scienceFontSize) || 10.5;
    const showColHairline = magazine.showColumnHairline !== false;
    const showDropCaps = magazine.showDropCaps !== false;
    const showPullQuotes = magazine.showPullQuotes !== false;
    const showSideRail = Boolean(magazine.showSideRail);

    chapters.forEach((ch, idx) => {
      const chNum = idx + 1;
      tocEntries.push({ chapter: ch, chNum, startPage: runningPage });
      const paginated = paginateChapterBlocks(ch, chNum, {
        sciencePrint: isSciencePrint,
        columns: scienceCols,
        showPullQuotes,
      });
      paginated.forEach((blks) => {
        chapterPagesList.push({ chapter: ch, chNum, blocks: blks });
      });
      runningPage += paginated.length;
    });

    // Inner Page 3: Contents page (right after Leadership 1-2 & optional Editor's Note)
    inner.push({
      label: 'Contents',
      render: (n, t) => (
        <PublicPageShell
          customLogoSrc={customLogoSrc}
          accent={accent}
          issueStamp={issueStamp}
          footerChapter="Contents"
          pageNumber={n}
          totalPages={t}
          sideTab="UP FRONT"
        >
          <div className="h-full flex flex-col justify-between pt-1">
            <div>
              <div className="flex items-end justify-between border-b border-slate-200 pb-2 mb-4">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>
                    {magazine.name} · {issueLabel}
                  </div>
                  <h2 className="font-bold text-[38px] leading-none text-slate-900" style={{ fontFamily: "Cambria, Georgia, serif" }}>
                    Contents
                  </h2>
                </div>
                <div className="text-right text-[10px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                  {chapters.length} Project{chapters.length === 1 ? '' : 's'} · {t} Pages
                </div>
              </div>
              <div className="space-y-3">
                {tocEntries.map(({ chapter, chNum, startPage }) => (
                  <div
                    key={chapter.id}
                    className="flex items-start gap-3 pb-2 border-b border-slate-100"
                  >
                    <span
                      className="font-bold text-[20px] leading-none w-8 shrink-0 tabular-nums"
                      style={{ color: accent, fontFamily: "Cambria, Georgia, serif" }}
                    >
                      {String(startPage).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[12.5px] text-slate-900 leading-snug">
                        Ch {chNum}: {chapter.title}
                      </div>
                      <div className="text-[9.5px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span
                          className="inline-block px-1.5 py-0.5 rounded text-[8px] font-bold uppercase text-white"
                          style={{ backgroundColor: getDepartmentColor(chapter.department) }}
                        >
                          {chapter.department || 'Research'}
                        </span>
                        <span className="truncate">{chapter.author}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-3.5 py-2 text-white flex items-center justify-between" style={{ backgroundColor: accent }}>
              <div>
                <div className="font-bold text-[11.5px]" style={{ fontFamily: "Cambria, Georgia, serif" }}>
                  {COLLEGE_INFO.name}
                </div>
                <div className="text-[8px] text-white/95">
                  {COLLEGE_INFO.addressLine2} · {COLLEGE_INFO.website}
                </div>
              </div>
            </div>
          </div>
        </PublicPageShell>
      ),
    });

    // Add all chapter pages
    chapterPagesList.forEach((cp) => {
      inner.push({
        label: `Ch ${cp.chNum}`,
        chapterId: cp.chapter.id,
        render: (n, t) => (
          <PublicPageShell
            customLogoSrc={customLogoSrc}
            accent={accent}
            issueStamp={issueStamp}
            footerChapter={`Ch ${cp.chNum}: ${String(cp.chapter.title).slice(0, 28)}`}
            pageNumber={n}
            totalPages={t}
            sideTab={isSciencePrint ? String(cp.chNum).padStart(2, '0') : cp.chapter.department || `CH ${cp.chNum}`}
            sciencePrint={isSciencePrint}
            department={cp.chapter.department || ''}
            showSideRail={showSideRail}
          >
            <div
              style={
                isSciencePrint && scienceCols > 1
                  ? {
                      columnCount: scienceCols,
                      columnGap: '20px',
                      columnRule: showColHairline ? '1px solid #cbd5e1' : undefined,
                      columnFill: 'auto',
                    }
                  : undefined
              }
            >
              {cp.blocks.map((blk, bi) => (
                <PublicBlockRenderer
                  key={blk.id || bi}
                  block={blk}
                  accent={accent}
                  protectImages={protectImages}
                  onZoomFigure={setLightbox}
                  sciencePrint={isSciencePrint}
                  scienceFontSize={scienceFontSize}
                  showDropCaps={showDropCaps}
                />
              ))}
            </div>
          </PublicPageShell>
        ),
      });
    });

    // Contributors Page
    if (magazine.contributorsPage !== false && chapters.length > 0) {
      inner.push({
        label: 'Contributors',
        render: (n, t) => (
          <PublicPageShell
            customLogoSrc={customLogoSrc}
            accent={accent}
            issueStamp={issueStamp}
            footerChapter="Contributors"
            pageNumber={n}
            totalPages={t}
            sideTab="AUTHORS"
          >
            <div className="pt-1">
              <div className="text-[9.5px] font-bold uppercase tracking-[0.18em]" style={{ color: accent }}>
                Student Researchers &amp; Authors
              </div>
              <h2 className="font-bold text-[28px] text-slate-900 mt-0.5 pb-2 border-b border-slate-200 mb-3" style={{ fontFamily: "Cambria, Georgia, serif" }}>
                Contributors
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {chapters.slice(0, 10).map((ch, idx) => {
                  const name = ch.author || `Chapter ${idx + 1} Author`;
                  const initials = name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'AU';
                  return (
                    <div key={ch.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                      <div
                        className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white font-bold text-[11px]"
                        style={{ backgroundColor: getDepartmentColor(ch.department) }}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[11px] text-slate-900 truncate">{name}</div>
                        <div className="text-[9px] text-slate-500 truncate">{ch.department} · Ch {idx + 1}</div>
                        <div className="text-[9px] text-slate-700 line-clamp-1 mt-0.5">{ch.title}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </PublicPageShell>
        ),
      });
    }

    // Thank You Page
    inner.push({
      label: 'Thank You',
      render: (n, t) => (
        <PublicPageShell
          customLogoSrc={customLogoSrc}
          accent={accent}
          issueStamp={issueStamp}
          footerChapter="Thank You"
          pageNumber={n}
          totalPages={t}
          sideTab="CLOSING"
        >
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-full max-w-[400px] border border-slate-200 bg-white p-7 shadow-sm">
              <div className="w-16 mx-auto mb-3">
                <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
              </div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: '#0E7C7B' }}>
                {issueLabel}
              </div>
              <h2 className="mt-1.5 font-bold uppercase text-[36px] leading-none text-slate-900" style={{ fontFamily: "Cambria, Georgia, serif" }}>
                Thank You
              </h2>
              <div className="mx-auto my-3 h-[3px] w-14" style={{ backgroundColor: accent }} />
              <div className="font-semibold text-[13px] text-slate-700">{magazine.name}</div>
              <div className="text-[10.5px] text-slate-500 mt-1">{chapters.length} Published Project Chapters</div>
              <div className="mt-4 pt-3 border-t border-slate-200 text-[10px]">
                <div className="font-bold" style={{ color: '#0E7C7B' }}>{COLLEGE_INFO.name}</div>
                <div className="text-blue-700 underline">{COLLEGE_INFO.website}</div>
              </div>
              {qrSvg && (
                <div className="mt-3 inline-flex flex-col items-center bg-white border border-slate-200 p-1.5 rounded">
                  <div className="w-16 h-16 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  <span className="mt-0.5 text-[7px] font-bold uppercase tracking-wider text-slate-600">
                    Scan to open
                  </span>
                </div>
              )}
            </div>
          </div>
        </PublicPageShell>
      ),
    });

    // Ensure EVEN inner pages so Back Cover sits closed alone
    if (inner.length % 2 === 1) {
      inner.push({
        label: 'Notes',
        render: (n, t) => (
          <PublicPageShell
            customLogoSrc={customLogoSrc}
            accent={accent}
            issueStamp={issueStamp}
            footerChapter="Notes"
            pageNumber={n}
            totalPages={t}
          >
            <div className="h-full flex flex-col pt-2">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] mb-3" style={{ color: accent }}>
                Notes
              </div>
              <div className="flex-1 flex flex-col justify-between py-1">
                {Array.from({ length: 18 }, (_, li) => (
                  <div key={li} className="border-b border-slate-200/90 h-6" />
                ))}
              </div>
            </div>
          </PublicPageShell>
        ),
      });
    }

    const innerTotal = inner.length;
    const frontCoverSrc = magazine.frontCoverImage || DEFAULT_FRONT_COVER;
    const backCoverSrc = magazine.backCoverImage || DEFAULT_BACK_COVER;

    return [
      {
        label: 'Front Cover',
        render: () => (
          <div
            className="flip-page-content relative overflow-hidden bg-[#0f172a] select-none"
            style={{
              width: `${PAGE_W}px`,
              height: `${PAGE_H}px`,
              borderRight: '3px solid rgba(15, 23, 42, 0.55)',
              borderBottom: '3px solid rgba(15, 23, 42, 0.55)',
            }}
          >
            <img
              src={frontCoverSrc}
              alt={`${magazine.name} cover`}
              draggable={false}
              onContextMenu={protectImages ? (e) => e.preventDefault() : undefined}
              className="absolute inset-0 w-full h-full object-cover block"
              style={{ objectPosition: `${magazine.frontCoverFocalX ?? 50}% ${magazine.frontCoverFocalY ?? 50}%` }}
            />
            <OverlayCollegeHeader customLogoSrc={customLogoSrc} />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-30"
              style={{
                width: '4.5%',
                background: 'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(255,255,255,0.18) 54%, transparent 100%)',
              }}
            />
          </div>
        ),
      },
      ...inner.map((ip, idx) => ({
        ...ip,
        render: () => ip.render(idx + 1, innerTotal),
      })),
      {
        label: 'Back Cover',
        render: () => (
          <div
            className="flip-page-content relative overflow-hidden bg-slate-900 select-none"
            style={{
              width: `${PAGE_W}px`,
              height: `${PAGE_H}px`,
              borderLeft: '3px solid rgba(15, 23, 42, 0.45)',
              borderBottom: '3px solid rgba(15, 23, 42, 0.45)',
            }}
          >
            <img
              src={backCoverSrc}
              alt={`${COLLEGE_INFO.name} back cover`}
              draggable={false}
              onContextMenu={protectImages ? (e) => e.preventDefault() : undefined}
              className="absolute inset-0 w-full h-full object-cover block"
              style={{ objectPosition: `${magazine.backCoverFocalX ?? 50}% ${magazine.backCoverFocalY ?? 45}%` }}
            />
            <OverlayCollegeHeader customLogoSrc={customLogoSrc} />
            {magazine.showBackCoverQr && qrSvg && (
              <div className="absolute inset-x-0 bottom-5 z-20 flex justify-center px-4">
                <div
                  className="rounded-xl p-2 flex flex-col items-center shadow-lg"
                  style={{ background: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(6px)' }}
                >
                  <div className="w-16 h-16 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  <span className="mt-1 text-[7px] font-bold uppercase tracking-wider text-[#1F2A44]">
                    Scan to open
                  </span>
                  <span className="text-[6px] text-slate-500 max-w-[160px] truncate">{publicIssueUrl}</span>
                </div>
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-30"
              style={{
                width: '4.5%',
                background: 'linear-gradient(270deg, rgba(0,0,0,0.40) 0%, rgba(255,255,255,0.18) 54%, transparent 100%)',
              }}
            />
          </div>
        ),
      },
    ];
  }, [magazine, chapters, customLogoSrc, accent, issueStamp, issueLabel, protectImages, qrSvg, publicIssueUrl]);

  // Responsive book scaling matching exact reference geometry
  const isSinglePage = stageSize.w < 900;
  let bookHeight = Math.round((isSinglePage ? 0.86 : 0.902) * stageSize.h);
  let pageWidthPx = Math.round(bookHeight * (PAGE_W / PAGE_H));
  let bookWidthPx = isSinglePage ? pageWidthPx : pageWidthPx * 2;
  const maxBookW = isSinglePage ? Math.round(0.92 * stageSize.w) : Math.round(0.775 * stageSize.w);
  if (bookWidthPx > maxBookW) {
    bookWidthPx = maxBookW;
    pageWidthPx = isSinglePage ? bookWidthPx : Math.floor(bookWidthPx / 2);
    bookHeight = Math.round(pageWidthPx * (PAGE_H / PAGE_W));
  }
  const scale = pageWidthPx / PAGE_W;

  // Jump to initialChapterId on mount if provided (e.g. from Admin Preview)
  const jumpedInitialRef = useRef(false);
  useEffect(() => {
    if (!initialChapterId || jumpedInitialRef.current || !pages.length) return;
    let idx = -1;
    if (initialChapterId === '__leadership_1__') idx = 1;
    else if (initialChapterId === '__leadership_2__') idx = 2;
    else idx = pages.findIndex((p) => p.chapterId === initialChapterId);
    if (idx > 0) {
      jumpedInitialRef.current = true;
      setCurrentPage(idx);
      window.setTimeout(() => pageFlipRef.current?.turnToPage(idx), 100);
    }
  }, [initialChapterId, pages]);

  useEffect(() => {
    const el = bookRef.current;
    if (!el || !pages.length) return undefined;
    const nodes = el.querySelectorAll('.flip-page');
    if (!nodes.length) return undefined;

    let instance = null;
    try {
      instance = new PageFlip(el, {
        width: pageWidthPx,
        height: bookHeight,
        size: 'fixed',
        minWidth: 160,
        maxWidth: 2800,
        minHeight: 160,
        maxHeight: 2800,
        maxShadowOpacity: 0.42,
        showCover: true,
        mobileScrollSupport: true,
        usePortrait: isSinglePage,
        flippingTime: 780,
        drawShadow: true,
        autoSize: false,
        clickEventForward: false,
        useMouseEvents: true,
        showPageCorners: true,
        startPage: Math.min(currentPage, Math.max(0, pages.length - 1)),
      });
      instance.loadFromHTML(nodes);
      instance.on('flip', (e) => {
        setCurrentPage(e.data);
        if (soundRef.current) playPageTurnSound();
      });
      pageFlipRef.current = instance;
    } catch {
      pageFlipRef.current = null;
    }

    return () => {
      try {
        instance?.destroy();
      } catch {
        // ignore
      }
      pageFlipRef.current = null;
    };
  }, [pages.length, pageWidthPx, bookHeight, isSinglePage]);

  const handleCloseBook = useCallback(() => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
      }
    } catch {
      // ignore
    }
    onClose?.();
  }, [onClose]);

  const flipNext = useCallback(() => {
    unlockPageTurnAudio();
    pageFlipRef.current?.flipNext();
  }, []);

  const flipPrev = useCallback(() => {
    unlockPageTurnAudio();
    pageFlipRef.current?.flipPrev();
  }, []);

  // Keyboard navigation (silent F for fullscreen, Esc to close)
  useEffect(() => {
    const onKey = (e) => {
      wakeChrome();
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        flipNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        flipPrev();
      } else if (e.key === 'Escape') {
        if (lightbox) setLightbox(null);
        else handleCloseBook();
      } else if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
        } else {
          (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)?.call(document.documentElement)?.catch?.(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wakeChrome, flipNext, flipPrev, handleCloseBook, lightbox]);

  const isClosedFront = !isSinglePage && currentPage === 0;
  const isClosedBack = !isSinglePage && pages.length > 1 && currentPage >= pages.length - 1;
  const bookTranslateX = isClosedFront ? -Math.round(pageWidthPx / 2) : isClosedBack ? Math.round(pageWidthPx / 2) : 0;

  return (
    <div
      ref={rootRef}
      onMouseMove={wakeChrome}
      onTouchStart={wakeChrome}
      className={`fixed inset-0 z-50 overflow-hidden bg-[#E3E9F2] ${allowTextCopy ? 'select-text' : 'select-none'}`}
      style={{ width: '100vw', height: '100dvh', touchAction: 'pan-y' }}
    >
      {/* Preview ribbon ONLY when opened in Preview Mode */}
      {isPreview && (
        <div className="fixed top-4 left-4 z-50 px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-bold shadow-md">
          PREVIEW (not published)
        </div>
      )}

      {/* ONLY TWO ICONS ON THE ENTIRE SCREEN: Sound on/off & Close X */}
      <div
        className={`fixed top-5 right-5 z-50 flex items-center gap-2 transition-opacity duration-300 ${
          chromeVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            unlockPageTurnAudio();
            const next = !soundEnabled;
            setSoundEnabled(next);
            if (next) playPageTurnSound();
          }}
          aria-label={soundEnabled ? 'Mute page-turn sound' : 'Turn sound on'}
          title={soundEnabled ? 'Sound On' : 'Sound Off'}
          className="ref-round-btn w-11 h-11"
        >
          {soundEnabled ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
        </button>
        <button
          type="button"
          onClick={handleCloseBook}
          aria-label="Close book"
          title="Close (Esc)"
          className="ref-round-btn w-11 h-11"
        >
          <X className="w-[18px] h-[18px]" />
        </button>
      </div>

      {/* Main centered Flipbook */}
      <main className="fixed inset-0 flex items-center justify-center overflow-hidden">
        <div
          className="relative transition-transform duration-700"
          style={{
            width: `${isSinglePage ? pageWidthPx : pageWidthPx * 2}px`,
            height: `${bookHeight}px`,
            transform: `translateX(${bookTranslateX}px)`,
          }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            if (relX < 0.14) setHoverSide('prev');
            else if (relX > 0.86) setHoverSide('next');
            else setHoverSide(null);
          }}
          onMouseLeave={() => setHoverSide(null)}
          onClick={(e) => {
            if (e.target.closest('img.cursor-zoom-in')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            if (isClosedFront) flipNext();
            else if (relX < 0.14) flipPrev();
            else if (relX > 0.86) flipNext();
          }}
        >
          {/* Hover-only subtle tooltip for edge clicking */}
          {hoverSide && chromeVisible && (
            <div
              className="pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-[11px] font-medium"
            >
              {hoverSide === 'prev' ? 'Previous page' : 'Next page'}
            </div>
          )}

          <div
            key={`${magazine.id}-${pages.length}-${pageWidthPx}-${bookHeight}-${isSinglePage}`}
            ref={bookRef}
            className="mx-auto shadow-2xl"
          >
            {pages.map((p, idx) => (
              <div
                key={`pub-p-${idx}`}
                className="flip-page"
                style={{ width: `${pageWidthPx}px`, height: `${bookHeight}px` }}
              >
                <div className="flip-page-scaler">
                  <div
                    className="flip-page-scaler-inner"
                    style={{ width: `${PAGE_W}px`, height: `${PAGE_H}px`, transform: `scale(${scale})` }}
                  >
                    {p.render()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Subtle 2-second toast when live SSE update completes */}
      {updatedToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-semibold shadow-lg">
          Updated
        </div>
      )}

      {/* Read-only Figure Lightbox (only X close button) */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/90 flex flex-col items-center justify-center p-6"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close image"
            className="fixed top-5 right-5 w-11 h-11 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightbox.src}
            alt={lightbox.caption || 'Enlarged figure'}
            className="max-w-full max-h-[85vh] object-contain bg-white rounded-lg p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            draggable={false}
          />
          {lightbox.caption && (
            <div className="mt-3 text-white/90 text-sm text-center max-w-2xl">{lightbox.caption}</div>
          )}
        </div>
      )}
    </div>
  );
}
