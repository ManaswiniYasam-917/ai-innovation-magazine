import React from 'react';
import { COLLEGE_INFO } from '../data/college';
import {
  DEFAULT_BACK_COVER,
  DEFAULT_FRONT_COVER,
  formatIssueLabel,
  getDepartmentColor,
} from '../data/magazines';
import { createDefaultLeadership } from '../data/leadership';
import { CollegeHeaderBanner, OrangeTemplateCurve } from './CollegeHeaderBanner';
import { CollegeLogo } from './CollegeLogo';
import { LeadershipPageContent } from './LeadershipPages';
import { EditableChapterBlock } from './EditableChapterBlock';
import { TYPO } from '../utils/paginator';

// Exact Reference Flipbook Page Geometry (620 x 812, aspect ~0.7635)
export const ISSUE_PAGE_W = 620;
export const ISSUE_PAGE_H = 812;
export const ISSUE_PAD_X = 32;
export const ISSUE_PAD_BOTTOM = 6;
export const ISSUE_HEADER_GAP = 10;
export const ISSUE_FOOTER_GAP = 8;

const stopFlip = (e) => e.stopPropagation();

function shortenTab(label, max = 18) {
  const s = String(label || 'ISSUE').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1).trim() + '…' : s;
}

/**
 * Reference Editorial Page Shell:
 *  - Square corners (no rounded page edges)
 *  - Full-width official Dr. RVR NRI header + curved orange line at top
 *  - Vertical orange side tab at OUTER edge (outer-left on odd/left, outer-right on even/right)
 *  - Crisp running footer: outer page number + "AI INNOVATION · JANUARY 2027" + chapter label
 *  - Matching curved orange line at bottom
 */
function IssuePageShell({
  customLogoSrc,
  pageWidth = ISSUE_PAGE_W,
  pageHeight = ISSUE_PAGE_H,
  sideTab = '',
  accentColor = '#F26522',
  issueStamp = '',
  footerChapter = '',
  pageNumber,
  totalPages,
  chapterTabs = [],
  activeChapterId = null,
  showChapterTabs = false,
  onJumpToPage,
  children,
}) {
  const isLeftPage = Number(pageNumber) % 2 === 1;
  const tabLabel = sideTab ? shortenTab(sideTab, 16) : '';
  const renderChapterTabs = showChapterTabs && Array.isArray(chapterTabs) && chapterTabs.length > 0;

  return (
    <div
      className="flip-page-content magazine-paper-texture flex flex-col relative"
      style={{
        width: `${pageWidth}px`,
        height: `${pageHeight}px`,
        padding: 0,
        borderRadius: 0,
        boxSizing: 'border-box',
        overflow: 'hidden',
        backgroundColor: '#FFFFFF',
      }}
    >
      {/* Subtle 3.5% opacity college logo watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        style={{ opacity: 0.035 }}
      >
        <div style={{ width: 270 }}>
          <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
        </div>
      </div>

      {/* Vertical orange side tab OR clickable numbered Chapter Tabs at OUTER page edge */}
      {renderChapterTabs ? (
        <div
          className="absolute z-30 flex flex-col gap-1"
          style={{
            top: 94,
            [isLeftPage ? 'left' : 'right']: 0,
          }}
        >
          {chapterTabs.slice(0, 12).map((ct) => {
            const isActive = activeChapterId && ct.id === activeChapterId;
            return (
              <button
                key={ct.id}
                type="button"
                title={`Chapter ${ct.num}: ${ct.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToPage?.(ct.startPage);
                }}
                className="flex items-center justify-center transition-all hover:scale-105 cursor-pointer shadow-sm"
                style={{
                  width: isActive ? 22 : 18,
                  height: 26,
                  backgroundColor: isActive ? accentColor : '#1F2A44',
                  color: '#FFFFFF',
                  fontSize: 8.5,
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  borderTopRightRadius: isLeftPage ? 4 : 0,
                  borderBottomRightRadius: isLeftPage ? 4 : 0,
                  borderTopLeftRadius: isLeftPage ? 0 : 4,
                  borderBottomLeftRadius: isLeftPage ? 0 : 4,
                  opacity: isActive ? 1 : 0.78,
                }}
              >
                {String(ct.num).padStart(2, '0')}
              </button>
            );
          })}
        </div>
      ) : (
        tabLabel && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-30 flex items-center justify-center"
            style={{
              top: 96,
              [isLeftPage ? 'left' : 'right']: 0,
              width: 18,
              padding: '10px 0',
              backgroundColor: accentColor,
              color: '#FFFFFF',
            }}
          >
            <span
              className="vertical-side-tab font-bold uppercase tracking-[0.18em] whitespace-nowrap"
              style={{
                fontSize: 9.5,
                lineHeight: 1,
                fontFamily: TYPO.bodyFont,
                transform: isLeftPage ? 'rotate(180deg)' : 'none',
              }}
            >
              {tabLabel}
            </span>
          </div>
        )
      )}

      {/* Fixed edge-to-edge official college template header + curved orange line */}
      <div className="shrink-0 relative z-20 w-full bg-white" style={{ marginBottom: `${ISSUE_HEADER_GAP}px` }}>
        <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
      </div>

      {/* Inner page body & running footer */}
      <div
        className="flex-1 min-h-0 flex flex-col justify-between relative z-10"
        style={{
          paddingLeft: `${ISSUE_PAD_X}px`,
          paddingRight: `${ISSUE_PAD_X}px`,
          paddingTop: '2px',
          paddingBottom: `${ISSUE_PAD_BOTTOM}px`,
        }}
      >
        <div
          className="flex-1 min-h-0 overflow-hidden relative z-10"
          onMouseDown={stopFlip}
          onPointerDown={stopFlip}
          onTouchStart={stopFlip}
          onClick={stopFlip}
        >
          {children}
        </div>

        {/* Running footer matching reference: page# outer corner + small-caps issue stamp + chapter */}
        <div
          className={`shrink-0 relative z-10 flex items-center border-t border-slate-200/90 gap-2.5 ${
            isLeftPage ? 'justify-start' : 'justify-end'
          }`}
          style={{
            marginTop: `${ISSUE_FOOTER_GAP}px`,
            paddingTop: 6,
            fontSize: '9px',
            fontFamily: TYPO.bodyFont,
            color: '#64748b',
          }}
        >
          {isLeftPage ? (
            <>
              <span className="shrink-0 font-bold text-[10.5px]" style={{ color: '#1F2A44' }}>
                {pageNumber}
              </span>
              <span className="shrink-0 font-semibold uppercase tracking-[0.14em] text-slate-600">
                {issueStamp}
              </span>
              {footerChapter && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="truncate uppercase tracking-[0.08em] text-slate-400">
                    {footerChapter}
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              {footerChapter && (
                <>
                  <span className="truncate uppercase tracking-[0.08em] text-slate-400 text-right">
                    {footerChapter}
                  </span>
                  <span className="text-slate-300">·</span>
                </>
              )}
              <span className="shrink-0 font-semibold uppercase tracking-[0.14em] text-slate-600">
                {issueStamp}
              </span>
              <span className="shrink-0 font-bold text-[10.5px]" style={{ color: '#1F2A44' }}>
                {pageNumber}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Bottom matching curved orange college-template line */}
      <div className="shrink-0 relative z-20 w-full bg-white">
        <OrangeTemplateCurve compact position="bottom" />
      </div>
    </div>
  );
}

function ChapterBlock({ block, accentColor, onZoomFigure }) {
  const isTop = Boolean(block.isTopOfPage);

  if (block.type === 'chapterOpener') {
    const chNum = String(block.chapterNumber || 1).padStart(2, '0');
    const deptColor = getDepartmentColor(block.department);
    return (
      <div
        style={{
          paddingTop: isTop ? 0 : 14,
          paddingBottom: 10,
          marginBottom: 8,
          borderBottom: `2px solid ${accentColor}`,
        }}
      >
        <div className="flex flex-wrap items-center gap-2 mb-1.5">
          <span
            className="font-bold uppercase tracking-[0.18em]"
            style={{
              fontFamily: TYPO.bodyFont,
              fontSize: 10.5,
              color: accentColor,
            }}
          >
            Chapter {chNum}
          </span>
          {block.department && (
            <span
              className="px-2 py-0.5 text-[8.5px] font-bold text-white uppercase tracking-wider"
              style={{ backgroundColor: deptColor }}
            >
              {block.department}
            </span>
          )}
          {Array.isArray(block.tags) &&
            block.tags
              .filter((t) => t && t !== block.department)
              .slice(0, 3)
              .map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 text-[8.5px] font-semibold bg-slate-100 text-slate-600 border border-slate-200"
                >
                  {t}
                </span>
              ))}
        </div>

        <h1
          style={{
            fontFamily: TYPO.headingFont,
            fontWeight: 700,
            fontSize: 28,
            lineHeight: 1.12,
            color: '#1F2A44',
            margin: 0,
          }}
        >
          {block.title}
        </h1>

        {(block.author || block.guide) && (
          <div
            className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px]"
            style={{ fontFamily: TYPO.bodyFont, color: '#475569' }}
          >
            {block.author && (
              <span>
                <strong style={{ color: '#1F2A44' }}>By:</strong> {block.author}
              </span>
            )}
            {block.guide && (
              <span>
                <strong style={{ color: '#0E7C7B' }}>Guide:</strong> {block.guide}
              </span>
            )}
          </div>
        )}

        {block.coverSrc && (
          <div
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onZoomFigure?.({ src: block.coverSrc, caption: block.title, alt: block.title });
            }}
            className="group relative mt-2.5 border border-slate-200 bg-white overflow-hidden cursor-zoom-in p-1.5"
          >
            <img
              src={block.coverSrc}
              alt={`${block.title} banner`}
              loading="lazy"
              draggable={false}
              style={{
                width: '100%',
                maxHeight: 200,
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto',
                filter: 'contrast(1.06) saturate(1.06) brightness(1.01)',
                imageRendering: 'auto',
              }}
            />
            <span className="print:hidden opacity-0 group-hover:opacity-100 transition-opacity absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 bg-slate-900/75 text-white text-[9px] font-semibold">
              <Maximize2 className="w-2.5 h-2.5" />
              Zoom
            </span>
          </div>
        )}
      </div>
    );
  }

  if (block.type === 'heading') {
    return (
      <div
        style={{
          paddingTop: isTop ? 0 : TYPO.headingGapTopMidPage,
          paddingBottom: TYPO.headingGapBottom,
          textAlign: 'center',
        }}
      >
        <div className="inline-flex items-center gap-2">
          {block.sectionNumber && (
            <span
              className="inline-flex items-center justify-center rounded-full text-white font-bold shrink-0"
              style={{
                width: 21,
                height: 21,
                fontSize: 10.5,
                backgroundColor: '#1F2A44',
                fontFamily: TYPO.headingFont,
              }}
            >
              {block.sectionNumber}
            </span>
          )}
          <h2
            style={{
              fontFamily: TYPO.headingFont,
              fontWeight: 700,
              fontSize: `${TYPO.headingSizePx}px`,
              lineHeight: 1.22,
              letterSpacing: '0.03em',
              textTransform: 'uppercase',
              color: '#1F2A44',
              margin: 0,
            }}
          >
            {block.title}
          </h2>
        </div>
        {block.subtitle && (
          <div style={{ fontFamily: TYPO.bodyFont, fontSize: `${TYPO.subLabelSizePx}px`, marginTop: 2, fontWeight: 700, fontStyle: 'normal', color: '#0E7C7B' }}>
            {block.subtitle}
          </div>
        )}
        <div style={{ width: 46, height: 2, margin: '4px auto 0', backgroundColor: accentColor }} />
      </div>
    );
  }

  if (block.type === 'subheading') {
    return (
      <div style={{ paddingTop: isTop ? 0 : TYPO.subheadingGapTop, paddingBottom: TYPO.subheadingGapBottom }}>
        <h3
          style={{
            fontFamily: TYPO.headingFont,
            fontWeight: 800,
            fontStyle: 'normal',
            fontSize: `${TYPO.subHeadingSizePx}px`,
            lineHeight: 1.32,
            color: '#0F172A',
            paddingLeft: 9,
            borderLeft: `3.5px solid ${accentColor}`,
            margin: 0,
          }}
        >
          {block.text}
        </h3>
      </div>
    );
  }

  if (block.type === 'paragraph') {
    return (
      <div style={{ paddingBottom: TYPO.paraGapBottom }}>
        <p
          className={block.isDropCap && !block.isPlaceholder ? 'magazine-drop-cap' : ''}
          style={{
            fontFamily: TYPO.bodyFont,
            fontSize: `${TYPO.bodySizePx}px`,
            lineHeight: TYPO.bodyLineHeight,
            color: block.isPlaceholder ? '#64748b' : '#1e293b',
            textAlign: block.isPlaceholder ? 'left' : 'justify',
            hyphens: block.isPlaceholder ? 'none' : 'auto',
            margin: 0,
          }}
        >
          {block.leadBold && (
            <strong
              style={{
                fontFamily: TYPO.headingFont,
                fontWeight: 800,
                fontStyle: 'normal',
                fontSize: `${TYPO.leadBoldSizePx}px`,
                color: '#0F172A',
              }}
            >
              {block.leadBold}{' '}
            </strong>
          )}
          {block.text}
        </p>
      </div>
    );
  }

  if (block.type === 'pullQuote') {
    return (
      <div style={{ paddingBottom: TYPO.pullQuoteGapBottom }}>
        <blockquote
          style={{
            margin: 0,
            padding: '9px 14px',
            borderLeft: `3px solid ${accentColor}`,
            backgroundColor: 'rgba(242, 101, 34, 0.05)',
            fontFamily: TYPO.headingFont,
            fontStyle: 'italic',
            fontSize: 13,
            lineHeight: 1.45,
            color: '#1F2A44',
          }}
        >
          {block.text}
        </blockquote>
      </div>
    );
  }

  if (block.type === 'listItem') {
    return (
      <div
        style={{
          paddingBottom: TYPO.listGapBottom,
          display: 'flex',
          alignItems: 'flex-start',
          gap: 7,
          paddingLeft: 4,
          fontFamily: TYPO.bodyFont,
          fontSize: `${TYPO.bodySizePx}px`,
          lineHeight: TYPO.bodyLineHeight,
          color: '#1e293b',
        }}
      >
        <span style={{ minWidth: block.ordered ? 18 : 10, fontWeight: 700, color: '#0E7C7B', flexShrink: 0 }}>
          {block.isContinuation ? '' : block.marker}
        </span>
        <span style={{ flex: 1, textAlign: 'justify', hyphens: 'auto' }}>
          {block.leadBold && !block.isContinuation && (
            <strong
              style={{
                fontFamily: TYPO.headingFont,
                fontWeight: 800,
                fontStyle: 'normal',
                fontSize: `${TYPO.leadBoldSizePx}px`,
                color: '#0F172A',
              }}
            >
              {block.leadBold}{' '}
            </strong>
          )}
          {block.text}
        </span>
      </div>
    );
  }

  if (block.type === 'figure') {
    const wPct = block.widthPct || 100;
    const maxH = block.clampedMaxHeight || block.maxHeight || TYPO.figureMaxHeight;
    return (
      <figure style={{ width: `${wPct}%`, margin: '0 auto', paddingBottom: TYPO.figureGapBottom }}>
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onZoomFigure?.(block);
          }}
          className="group relative bg-white overflow-hidden cursor-zoom-in border border-slate-200 p-1.5"
        >
          <img
            src={block.src}
            alt={block.alt || block.caption || 'Figure'}
            loading="lazy"
            draggable={false}
            style={{
              width: '100%',
              height: 'auto',
              maxHeight: maxH,
              objectFit: 'contain',
              display: 'block',
              margin: '0 auto',
              filter: 'contrast(1.06) saturate(1.07) brightness(1.01)',
              imageRendering: 'auto',
            }}
          />
          <span className="print:hidden opacity-0 group-hover:opacity-100 transition-opacity absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 bg-slate-900/75 text-white text-[9px] font-semibold">
            <Maximize2 className="w-2.5 h-2.5" />
            Zoom to read
          </span>
        </div>
        {block.caption && (
          <figcaption style={{ fontFamily: TYPO.bodyFont, fontSize: 10, color: '#475569', marginTop: 3, textAlign: 'center', fontWeight: 500 }}>
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (block.type === 'galleryRow') {
    const maxImgH = block.clampedMaxHeight || 225;
    return (
      <div style={{ paddingBottom: TYPO.figureGapBottom, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        {block.items.map((it) => (
          <figure key={it.figKey} style={{ margin: 0 }}>
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onZoomFigure?.(it);
              }}
              className="group relative bg-white overflow-hidden cursor-zoom-in border border-slate-200 p-1.5"
            >
              <img
                src={it.src}
                alt={it.alt || it.caption || 'Screenshot'}
                loading="lazy"
                draggable={false}
                style={{
                  width: '100%',
                  maxHeight: maxImgH,
                  objectFit: 'contain',
                  display: 'block',
                  margin: '0 auto',
                  filter: 'contrast(1.06) saturate(1.06) brightness(1.01)',
                  imageRendering: 'auto',
                }}
              />
            </div>
            {it.caption && (
              <figcaption style={{ fontSize: 9, color: '#475569', textAlign: 'center', marginTop: 3, fontWeight: 500 }}>
                {it.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    );
  }

  if (block.type === 'table') {
    return (
      <div style={{ paddingBottom: TYPO.tableGapBottom }}>
        <div className="border border-slate-300 overflow-hidden bg-white">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: TYPO.bodyFont, fontSize: '10.6px', lineHeight: 1.4 }}>
            <thead>
              <tr style={{ backgroundColor: '#1F2A44', color: '#ffffff' }}>
                {block.headers.map((h, hi) => (
                  <th key={hi} style={{ padding: '6px 9px', textAlign: 'left', fontWeight: 700 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri} style={{ backgroundColor: ri % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                  {row.map((cell, ci) => (
                    <td key={ci} style={{ padding: '5px 9px', color: '#1e293b', borderTop: '1px solid #e2e8f0' }}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return null;
}

/**
 * Generates ALL pages for one complete real-book Magazine Issue:
 *  0) Front Cover (single closed page): full-bleed robot cover with hard-cover spine, board edge & shadow
 *  1..innerTotal (always EVEN, numbered 1..innerTotal):
 *     1) Inside Front Cover (left of spread 1): clean white page with college header & issue line
 *     2) Issue Title Page (right of spread 1)
 *     3..) Contents spread(s), optional Editor's Note, Chapters 1..N, Thank-You page (white + watermark)
 *     Optional "Notes" ruled page if inner count would otherwise be odd
 *  last) Back Cover (single closed page): full-bleed college building photo with hard-cover spine on right
 */
export function buildIssueBookPages(magazine, issueLayout, customLogoSrc, options = {}) {
  const {
    pageWidth = ISSUE_PAGE_W,
    pageHeight = ISSUE_PAGE_H,
    qrDataUrl = '',
    onZoomFigure,
    onJumpToPage,
    columns = 1,
    editMode = false,
    showChapterTabs = true,
    showContributorsPage = true,
    enableCoverSweep = true,
    selectedFigId = null,
    onSelectFig,
    onEditOpener,
    onEditBlock,
    onMoveBlock,
    onDuplicateBlock,
    onDeleteBlock,
    onInsertBlock,
    onPickFigureImage,
    onCropFigure,
    onReEnhanceFigure,
    onUpdateEditorNote,
    onUpdateLeadershipTitle,
    onUpdateLeadershipMember,
    onMoveLeadershipMember,
    onPickLeadershipPhoto,
    onSaveDefaultLeadership,
    onUseDefaultLeadership,
    savedDefaultToast = false,
  } = options;

  const accent = magazine.accentColor || '#F26522';
  const issueLabel = formatIssueLabel(magazine);
  const issueStamp = `${String(magazine.name || 'AI INNOVATION').toUpperCase()}  ·  ${String(magazine.month || 'JANUARY').toUpperCase()} ${magazine.year || ''}`.trim();

  const {
    visibleChapters = [],
    chapterEntries = [],
    flatContentPages = [],
    tocPageCount = 1,
    hasEditorNote = false,
    tocRowsPerPage = 9,
  } = issueLayout;

  const frontCoverSrc = magazine.frontCoverImage || DEFAULT_FRONT_COVER;
  const ffx = magazine.frontCoverFocalX ?? 50;
  const ffy = magazine.frontCoverFocalY ?? 50;
  const showTitleOnCover = Boolean(magazine.showTitleOnCover);

  const backCoverSrc =
    magazine.backCoverImage ||
    (magazine.thankYouImage && magazine.thankYouImage !== 'none' ? magazine.thankYouImage : '') ||
    DEFAULT_BACK_COVER;
  const bfx = magazine.backCoverFocalX ?? magazine.thankYouFocalX ?? 50;
  const bfy = magazine.backCoverFocalY ?? magazine.thankYouFocalY ?? 45;
  const showBackCoverChip = Boolean(magazine.showBackCoverChip);
  const showBackCoverQr = Boolean(magazine.showBackCoverQr);
  const showBackCoverAbout = Boolean(magazine.showBackCoverAbout);

  const chapterTabs = chapterEntries.map((ce) => ({
    id: ce.chapter.id,
    num: ce.chapterNumber,
    title: ce.chapter.title,
    startPage: ce.startPage,
  }));

  const allLeadership =
    Array.isArray(magazine.leadership) && magazine.leadership.length > 0
      ? magazine.leadership
      : createDefaultLeadership(magazine.department || 'CSE-AIML');
  const leadershipPage1 = allLeadership.filter((m) => m.page === 1 || m.role === 'chairman' || m.role === 'vc');
  const leadershipPage2 = allLeadership.filter((m) => m.page === 2 || (!['chairman', 'vc'].includes(m.role)));

  const innerPages = [];

  // Inner p.1: OUR LEADERSHIP (Chairman & Vice-Chancellor)
  innerPages.push({
    label: 'Our Leadership',
    group: 'Leadership',
    render: (num, total) => (
      <IssuePageShell
        customLogoSrc={customLogoSrc}
        pageWidth={pageWidth}
        pageHeight={pageHeight}
        sideTab="LEADERSHIP"
        accentColor={accent}
        issueStamp={`LEADERSHIP  ·  ${issueStamp}`}
        footerChapter=""
        pageNumber={num}
        totalPages={total}
      >
        <LeadershipPageContent
          pageNum={1}
          kicker="OUR LEADERSHIP"
          title={magazine.leadershipPage1Title || 'Guiding Our Innovators'}
          members={leadershipPage1}
          accentColor={accent}
          editMode={editMode}
          onChangeTitle={(val) => onUpdateLeadershipTitle?.(1, val)}
          onUpdateMember={onUpdateLeadershipMember}
          onMoveMember={(id, dir) => onMoveLeadershipMember?.(1, id, dir)}
          onPickPhoto={onPickLeadershipPhoto}
          onSaveAsDefault={onSaveDefaultLeadership}
          onUseDefault={onUseDefaultLeadership}
          savedDefaultToast={savedDefaultToast}
        />
      </IssuePageShell>
    ),
  });

  // Inner p.2: ACADEMIC LEADERSHIP (Principal, Registrar & HOD)
  innerPages.push({
    label: 'Academic Leadership',
    group: 'Leadership',
    render: (num, total) => (
      <IssuePageShell
        customLogoSrc={customLogoSrc}
        pageWidth={pageWidth}
        pageHeight={pageHeight}
        sideTab="LEADERSHIP"
        accentColor={accent}
        issueStamp={`LEADERSHIP  ·  ${issueStamp}`}
        footerChapter=""
        pageNumber={num}
        totalPages={total}
      >
        <LeadershipPageContent
          pageNum={2}
          kicker="ACADEMIC LEADERSHIP"
          title={magazine.leadershipPage2Title || 'Messages from the Management'}
          members={leadershipPage2}
          accentColor={accent}
          editMode={editMode}
          onChangeTitle={(val) => onUpdateLeadershipTitle?.(2, val)}
          onUpdateMember={onUpdateLeadershipMember}
          onMoveMember={(id, dir) => onMoveLeadershipMember?.(2, id, dir)}
          onPickPhoto={onPickLeadershipPhoto}
        />
      </IssuePageShell>
    ),
  });

  // (b) OPTIONAL EDITOR'S NOTE (placed BEFORE Contents)
  if (hasEditorNote) {
    innerPages.push({
      label: "Editor's Note",
      group: 'Front Matter',
      render: (num, total) => (
        <IssuePageShell
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          sideTab="UP FRONT"
          accentColor={accent}
          issueStamp={issueStamp}
          footerChapter="From the Editor"
          pageNumber={num}
          totalPages={total}
          chapterTabs={chapterTabs}
          showChapterTabs={showChapterTabs}
          onJumpToPage={onJumpToPage}
        >
          <div className="h-full flex flex-col justify-between pt-2 pb-1">
            <div>
              <div
                className="font-bold uppercase tracking-[0.18em]"
                style={{ fontSize: 9.5, color: accent, fontFamily: TYPO.bodyFont }}
              >
                From the Editor
              </div>
              <h2
                className="mt-1 font-bold"
                style={{
                  fontFamily: TYPO.headingFont,
                  fontSize: 34,
                  lineHeight: 1.08,
                  color: '#111827',
                  margin: '4px 0 14px 0',
                }}
              >
                Editor&apos;s Note
              </h2>
              {editMode ? (
                <textarea
                  value={magazine.editorNote || ''}
                  onChange={(e) => onUpdateEditorNote?.({ editorNote: e.target.value })}
                  placeholder="Write an Editor's Note (~80 words)..."
                  rows={12}
                  className="w-full rounded border border-dashed border-orange-300 bg-orange-50/30 p-3 text-[12px] leading-[1.64] text-slate-800 outline-none focus:border-orange-500"
                  style={{ fontFamily: TYPO.bodyFont }}
                />
              ) : (
                <div
                  className="magazine-drop-cap whitespace-pre-line text-[12px] leading-[1.64] text-slate-800"
                  style={{
                    fontFamily: TYPO.bodyFont,
                    textAlign: 'justify',
                    columnCount: columns === 2 ? 2 : 1,
                    columnGap: '20px',
                  }}
                >
                  {magazine.editorNote}
                </div>
              )}

              {(editMode || magazine.editorSignatureName || magazine.editorSignatureDesignation) && (
                <div className="mt-6 pt-3 border-t border-slate-200">
                  {editMode ? (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={magazine.editorSignatureName || ''}
                        onChange={(e) => onUpdateEditorNote?.({ editorSignatureName: e.target.value })}
                        placeholder="Signature Name (e.g. Dr. A. Kumar)"
                        className="rounded border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-800"
                      />
                      <input
                        type="text"
                        value={magazine.editorSignatureDesignation || ''}
                        onChange={(e) => onUpdateEditorNote?.({ editorSignatureDesignation: e.target.value })}
                        placeholder="Designation (e.g. Chief Editor)"
                        className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600"
                      />
                    </div>
                  ) : (
                    <div>
                      {magazine.editorSignatureName && (
                        <div className="font-bold text-[13px] italic" style={{ fontFamily: TYPO.headingFont, color: '#1F2A44' }}>
                          {magazine.editorSignatureName}
                        </div>
                      )}
                      {magazine.editorSignatureDesignation && (
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                          {magazine.editorSignatureDesignation}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500">
              <span className="font-bold uppercase tracking-[0.12em]" style={{ color: '#1F2A44' }}>
                Editorial Board · {COLLEGE_INFO.name}
              </span>
              <span>{issueLabel}</span>
            </div>
          </div>
        </IssuePageShell>
      ),
    });
  }

  // (c) REFERENCE-STYLE "CONTENTS" SPREAD PAGE(S)
  for (let t = 0; t < tocPageCount; t++) {
    const slice = chapterEntries.slice(t * tocRowsPerPage, (t + 1) * tocRowsPerPage);
    // Group slice by department preserving order (reference editorial look!)
    const grouped = [];
    slice.forEach((entry) => {
      const dept = entry.chapter.department || 'General';
      let bucket = grouped.find((g) => g.dept === dept);
      if (!bucket) {
        bucket = { dept, items: [] };
        grouped.push(bucket);
      }
      bucket.items.push(entry);
    });

    innerPages.push({
      label: t === 0 ? 'Contents' : `Contents (${t + 1})`,
      group: 'Front Matter',
      render: (num, total) => (
        <IssuePageShell
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          sideTab="UP FRONT"
          accentColor={accent}
          issueStamp={issueStamp}
          footerChapter="Contents"
          pageNumber={num}
          totalPages={total}
          chapterTabs={chapterTabs}
          showChapterTabs={showChapterTabs}
          onJumpToPage={onJumpToPage}
        >
          <div className="h-full flex flex-col justify-between pt-1">
            {/* Reference Header: giant serif "Contents" + Issue Name & Totals top-right */}
            <div>
              <div className="flex items-end justify-between border-b border-slate-900/15 pb-2 mb-4">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>
                    {magazine.name} · {issueLabel}
                  </div>
                  <h2
                    className="font-bold leading-none"
                    style={{
                      fontFamily: TYPO.headingFont,
                      fontSize: 40,
                      color: '#111827',
                      margin: '2px 0 0 0',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    Contents
                  </h2>
                </div>
                <div className="text-right leading-tight pb-0.5">
                  <div className="font-bold text-[11.5px] tracking-[0.06em]" style={{ color: accent, fontFamily: TYPO.headingFont }}>
                    {visibleChapters.length} PROJECT{visibleChapters.length === 1 ? '' : 'S'} · {total} PAGES
                  </div>
                  <div className="text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-600">
                    {magazine.department || 'CSE-AIML'}
                  </div>
                </div>
              </div>

              {slice.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center p-10 border border-dashed border-slate-300 bg-slate-50 mt-6">
                  <p className="text-sm font-bold" style={{ color: '#1F2A44' }}>
                    No Chapters Imported Yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-[300px]">
                    Open the Chapters drawer or click Add Project to import `.docx` or `.pdf` projects into this issue.
                  </p>
                </div>
              ) : (
                /* Two-column editorial Contents matching reference screenshot */
                <div className="grid grid-cols-[41%_59%] gap-5">
                  {/* Left column: Cover thumbnail + caption + college masthead box */}
                  <div className="space-y-3">
                    <div className="bg-white border border-slate-200 p-1">
                      <img
                        src={frontCoverSrc}
                        alt={`${magazine.name} thumbnail`}
                        className="w-full aspect-[3/4] object-cover block"
                        style={{ objectPosition: `${ffx}% ${ffy}%` }}
                      />
                    </div>
                    <p className="text-[8.8px] leading-snug text-slate-500" style={{ fontFamily: TYPO.bodyFont }}>
                      <strong>{magazine.name}</strong> ({issueLabel}) brings together student AI &amp; engineering research formatted to the official institutional template.
                    </p>

                    <div className="bg-[#F3F4F6] border border-slate-200/80 p-3 space-y-2 text-[8.8px] text-slate-700 leading-snug">
                      <div
                        className="font-bold uppercase tracking-[0.14em] pb-1 border-b border-slate-300/70"
                        style={{ color: '#1F2A44', fontSize: 9.2 }}
                      >
                        {COLLEGE_INFO.shortName || 'Dr. RVR NRI Institute'}
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-slate-800">Issue</span>
                          <span>{issueLabel}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-slate-800">Chapters</span>
                          <span>{visibleChapters.length}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-slate-800">Pages</span>
                          <span>{total}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-slate-800">Format</span>
                          <span>Official Template</span>
                        </div>
                      </div>
                      <p className="pt-1.5 border-t border-slate-300/70 text-[8px] text-slate-500">
                        {COLLEGE_INFO.status}. {COLLEGE_INFO.addressLine1}, {COLLEGE_INFO.addressLine2}.
                      </p>
                    </div>
                  </div>

                  {/* Right column: Department-grouped chapters with big bold page numbers */}
                  <div className="space-y-3.5">
                    {grouped.map((g, gi) => (
                      <div key={g.dept} className={gi > 0 ? 'pt-2.5 border-t border-slate-200' : ''}>
                        <div
                          className="font-bold uppercase tracking-[0.16em] mb-1.5"
                          style={{ fontSize: 8.8, color: accent, fontFamily: TYPO.bodyFont }}
                        >
                          {g.dept}
                        </div>
                        <div className="space-y-2.5">
                          {g.items.map(({ chapter, startPage }) => {
                            const desc = chapter.author || (chapter.summary ? String(chapter.summary).slice(0, 74) : '');
                            return (
                              <button
                                key={chapter.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onJumpToPage?.(startPage);
                                }}
                                className="w-full text-left flex items-start gap-2.5 hover:bg-slate-100/80 -mx-1 px-1 py-0.5 transition-colors"
                              >
                                <span
                                  className="font-bold leading-none shrink-0 tabular-nums w-8 pt-0.5"
                                  style={{
                                    fontFamily: TYPO.headingFont,
                                    fontSize: 20,
                                    color: accent,
                                  }}
                                >
                                  {String(startPage).padStart(2, '0')}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className="font-bold text-[12.5px] leading-snug text-[#1F2A44]"
                                    style={{ fontFamily: TYPO.headingFont }}
                                  >
                                    {chapter.title}
                                  </div>
                                  {desc && (
                                    <div className="text-[8.8px] leading-snug text-slate-500 line-clamp-2 mt-0.5">
                                      {desc}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom accent callout bar + College Address & QR Code (moved from old Title Page) */}
            <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="flex-1 px-3.5 py-2 text-white flex items-center justify-between gap-3" style={{ backgroundColor: accent }}>
                <div>
                  <div className="font-bold leading-tight text-[12px]" style={{ fontFamily: TYPO.headingFont }}>
                    {COLLEGE_INFO.name}
                  </div>
                  <div className="text-[8px] text-white/95">
                    {COLLEGE_INFO.addressLine2} · {COLLEGE_INFO.website}
                  </div>
                </div>
              </div>
              {qrDataUrl && (
                <div className="shrink-0 flex flex-col items-center bg-white border border-slate-200 p-1">
                  <img src={qrDataUrl} alt="Scan to open issue" className="w-[46px] h-[46px] block" />
                  <span className="font-bold uppercase tracking-wider" style={{ fontSize: 6.5, color: '#1F2A44' }}>
                    Scan
                  </span>
                </div>
              )}
            </div>
          </div>
        </IssuePageShell>
      ),
    });
  }

  // (d) CHAPTER 1 .. CHAPTER N PAGES
  flatContentPages.forEach((fp, idx) => {
    const shortTitle =
      String(fp.chapterTitle || '').length > 34
        ? String(fp.chapterTitle).slice(0, 32).trim() + '…'
        : fp.chapterTitle;
    const chObj = visibleChapters.find((c) => c.id === fp.chapterId);
    const sideTabLabel = chObj?.department || `CHAPTER ${fp.chapterNumber}`;

    if (fp.isNotesPage) {
      innerPages.push({
        label: `Ch ${fp.chapterNumber} Notes`,
        group: `Chapter ${fp.chapterNumber}: ${shortTitle}`,
        chapterId: fp.chapterId,
        chapterNumber: fp.chapterNumber,
        chapterTitle: fp.chapterTitle,
        render: (num, total) => (
          <IssuePageShell
            customLogoSrc={customLogoSrc}
            pageWidth={pageWidth}
            pageHeight={pageHeight}
            sideTab="NOTES"
            accentColor={accent}
            issueStamp={issueStamp}
            footerChapter={`Ch ${fp.chapterNumber} · Notes`}
            pageNumber={num}
            totalPages={total}
          >
            <div className="h-full flex flex-col pt-2">
              <div className="flex items-baseline justify-between border-b-2 border-slate-900 pb-2 mb-3">
                <h2
                  className="font-bold uppercase tracking-wider"
                  style={{ fontFamily: TYPO.headingFont, fontSize: 22, color: '#0F172A', margin: 0 }}
                >
                  Notes
                </h2>
                <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-500 truncate max-w-[340px]">
                  Chapter {String(fp.chapterNumber).padStart(2, '0')} · {shortTitle}
                </span>
              </div>
              <div className="flex-1 flex flex-col justify-between py-1">
                {Array.from({ length: 18 }, (_, li) => (
                  <div key={li} className="border-b border-slate-200/90 h-6" />
                ))}
              </div>
            </div>
          </IssuePageShell>
        ),
      });
      return;
    }

    innerPages.push({
      label: `Ch ${fp.chapterNumber}`,
      group: `Chapter ${fp.chapterNumber}: ${shortTitle}`,
      chapterId: fp.chapterId,
      chapterNumber: fp.chapterNumber,
      chapterTitle: fp.chapterTitle,
      render: (num, total) => (
        <IssuePageShell
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          sideTab={sideTabLabel}
          accentColor={accent}
          issueStamp={issueStamp}
          footerChapter={`Ch ${fp.chapterNumber}: ${shortTitle}`}
          pageNumber={num}
          totalPages={total}
          chapterTabs={chapterTabs}
          activeChapterId={fp.chapterId}
          showChapterTabs={showChapterTabs}
          onJumpToPage={onJumpToPage}
        >
          <div
            style={
              columns === 2
                ? {
                    columnCount: 2,
                    columnGap: '18px',
                    columnRule: '1px solid #e2e8f0',
                  }
                : undefined
            }
          >
            {fp.items.map((block, bi) => (
              <EditableChapterBlock
                key={`${idx}-${bi}-${block.id || bi}`}
                chapterId={fp.chapterId}
                block={block}
                accentColor={accent}
                editMode={editMode}
                selectedFigId={selectedFigId}
                onSelectFig={onSelectFig}
                onEditOpener={onEditOpener}
                onEditBlock={onEditBlock}
                onMoveBlock={onMoveBlock}
                onDuplicateBlock={onDuplicateBlock}
                onDeleteBlock={onDeleteBlock}
                onInsertBlock={onInsertBlock}
                onPickFigureImage={onPickFigureImage}
                onCropFigure={onCropFigure}
                onReEnhanceFigure={onReEnhanceFigure}
                onZoomFigure={onZoomFigure}
              />
            ))}
          </div>
        </IssuePageShell>
      ),
    });
  });

  // (e) CONTRIBUTORS PAGE (grid of all authors with initials fallback & chapter jump)
  if (showContributorsPage && chapterEntries.length > 0) {
    innerPages.push({
      label: 'Contributors',
      group: 'Closing',
      render: (num, total) => (
        <IssuePageShell
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          sideTab="CONTRIBUTORS"
          accentColor={accent}
          issueStamp={issueStamp}
          footerChapter="Contributors"
          pageNumber={num}
          totalPages={total}
          chapterTabs={chapterTabs}
          showChapterTabs={showChapterTabs}
          onJumpToPage={onJumpToPage}
        >
          <div className="h-full flex flex-col pt-1">
            <div className="border-b border-slate-200 pb-2.5 mb-3">
              <div className="text-[9.5px] font-bold uppercase tracking-[0.18em]" style={{ color: accent }}>
                Student Researchers &amp; Authors
              </div>
              <h2
                className="font-bold leading-tight mt-0.5"
                style={{ fontFamily: TYPO.headingFont, fontSize: 30, color: '#1F2A44' }}
              >
                Contributors
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 content-start flex-1 overflow-hidden">
              {chapterEntries.slice(0, 10).map(({ chapter, chapterNumber, startPage }) => {
                const rawName = String(chapter.author || `Chapter ${chapterNumber} Author`).trim();
                const initials = rawName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('') || 'AU';
                const deptColor = getDepartmentColor(chapter.department);
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onJumpToPage?.(startPage);
                    }}
                    className="text-left flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-orange-50/60 hover:border-orange-300 transition-colors"
                  >
                    {chapter.authorPhoto ? (
                      <img
                        src={chapter.authorPhoto}
                        alt={rawName}
                        className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-300"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white font-bold text-[12px]"
                        style={{ backgroundColor: deptColor }}
                      >
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[11.5px] text-slate-900 truncate">{rawName}</div>
                      {chapter.rollNo && (
                        <div className="text-[9.5px] text-slate-500 truncate">{chapter.rollNo}</div>
                      )}
                      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                        <span
                          className="inline-block px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider text-white"
                          style={{ backgroundColor: deptColor }}
                        >
                          {chapter.department || 'Research'}
                        </span>
                        <span className="text-[9px] font-bold" style={{ color: accent }}>
                          Ch {String(chapterNumber).padStart(2, '0')} · p.{startPage}
                        </span>
                      </div>
                      <div className="mt-1 text-[9.5px] text-slate-700 line-clamp-1 font-medium">
                        {chapter.title}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </IssuePageShell>
      ),
    });
  }

  // (f) THANK YOU PAGE (clean white page with light college watermark, card, & QR)
  innerPages.push({
    label: 'Thank You',
    group: 'Closing',
    render: (num, total) => (
      <IssuePageShell
        customLogoSrc={customLogoSrc}
        pageWidth={pageWidth}
        pageHeight={pageHeight}
        sideTab="CLOSING"
        accentColor={accent}
        issueStamp={issueStamp}
        footerChapter="Thank You"
        pageNumber={num}
        totalPages={total}
      >
        <div className="h-full flex flex-col items-center justify-center text-center px-6">
          <div className="w-full max-w-[430px] border border-slate-200 bg-white/90 p-7 shadow-sm">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="w-16 p-1 border border-slate-200 bg-white">
                <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
              </div>
            </div>
            <div
              className="text-[10px] font-bold uppercase tracking-[0.22em]"
              style={{ color: '#0E7C7B', fontFamily: TYPO.bodyFont }}
            >
              {issueLabel}
            </div>
            <h2
              className="mt-1.5 font-bold uppercase tracking-wide"
              style={{ fontFamily: TYPO.headingFont, fontSize: 38, lineHeight: 1.05, color: '#1F2A44' }}
            >
              Thank You
            </h2>
            <div className="mx-auto my-3.5 h-[3px] w-14" style={{ backgroundColor: accent }} />
            <p className="text-[13px] font-semibold text-slate-700">{magazine.name}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {visibleChapters.length} Published Project Chapter{visibleChapters.length === 1 ? '' : 's'}
            </p>
            <div className="mt-4 pt-3 border-t border-slate-200 text-[10.5px]">
              <div className="font-bold" style={{ color: '#0E7C7B' }}>
                {COLLEGE_INFO.name}
              </div>
              <div className="text-college-link underline">{COLLEGE_INFO.website}</div>
            </div>
            {qrDataUrl && (
              <div className="mt-4 inline-flex flex-col items-center bg-white border border-slate-200 p-1.5">
                <img src={qrDataUrl} alt="Scan to open issue" className="w-16 h-16 block" />
                <span className="mt-0.5 font-bold uppercase tracking-wider" style={{ fontSize: 7, color: '#1F2A44' }}>
                  Scan to open
                </span>
              </div>
            )}
          </div>
        </div>
      </IssuePageShell>
    ),
  });

  // Ensure inner page count is EVEN so Back Cover sits alone on its own closed page
  if (innerPages.length % 2 === 1) {
    innerPages.push({
      label: 'Notes',
      group: 'Closing',
      render: (num, total) => (
        <IssuePageShell
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          pageHeight={pageHeight}
          sideTab="NOTES"
          accentColor={accent}
          issueStamp={issueStamp}
          footerChapter="Notes"
          pageNumber={num}
          totalPages={total}
        >
          <div className="h-full flex flex-col pt-2">
            <div className="flex items-baseline justify-between border-b border-slate-300 pb-2 mb-3">
              <h2
                className="font-bold uppercase tracking-wider"
                style={{ fontFamily: TYPO.headingFont, fontSize: 20, color: '#1F2A44', margin: 0 }}
              >
                Notes
              </h2>
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                {issueLabel}
              </span>
            </div>
            <div className="flex-1 flex flex-col justify-between py-1">
              {Array.from({ length: 18 }, (_, li) => (
                <div key={li} className="border-b border-slate-200/90 h-6" />
              ))}
            </div>
          </div>
        </IssuePageShell>
      ),
    });
  }

  const innerTotal = innerPages.length;

  // Assemble final page sequence: [Front Cover (0)] + [Inner 1..innerTotal] + [Back Cover (last)]
  const pageDefs = [
    {
      label: 'Front Cover',
      group: 'Cover',
      isCover: true,
      render: () => (
        <div
          className="flip-page-content relative overflow-hidden bg-[#0f172a] select-none"
          style={{
            width: `${pageWidth}px`,
            height: `${pageHeight}px`,
            padding: 0,
            borderRadius: 0,
            borderRight: '3px solid rgba(15, 23, 42, 0.55)',
            borderBottom: '3px solid rgba(15, 23, 42, 0.55)',
          }}
        >
          <img
            src={frontCoverSrc}
            alt={`${magazine.name} front cover`}
            draggable={false}
            className="thankyou-bg-exact w-full h-full block"
            style={{
              objectFit: 'cover',
              objectPosition: `${ffx}% ${ffy}%`,
            }}
          />
          {enableCoverSweep && <div aria-hidden="true" className="cover-light-sweep pointer-events-none" />}
          {/* Hard-cover left spine strip (~2% width) & subtle gloss highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10"
            style={{
              width: '4.5%',
              background:
                'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.18) 38%, rgba(255,255,255,0.20) 54%, rgba(255,255,255,0.05) 75%, transparent 100%)',
            }}
          />
          {showTitleOnCover && (
            <div
              className="absolute inset-x-0 bottom-0 z-20 px-7 pb-7 pt-16 text-white"
              style={{
                background: 'linear-gradient(to top, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.45) 55%, transparent 100%)',
              }}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-orange-300">
                {magazine.month} {magazine.year}
              </div>
              <div
                className="mt-1 font-bold text-3xl leading-tight"
                style={{ fontFamily: TYPO.headingFont }}
              >
                {magazine.name}
              </div>
            </div>
          )}
        </div>
      ),
    },
    ...innerPages.map((ip, idx) => ({
      ...ip,
      innerPageNumber: idx + 1,
      innerTotal,
      render: (_rawNum, _rawTotal, renderOpts) => ip.render(idx + 1, innerTotal, renderOpts),
    })),
    {
      label: 'Back Cover',
      group: 'Cover',
      isCover: true,
      render: () => (
        <div
          className="flip-page-content relative overflow-hidden bg-white flex flex-col select-none"
          style={{
            width: `${pageWidth}px`,
            height: `${pageHeight}px`,
            padding: 0,
            borderRadius: 0,
            borderLeft: '3px solid rgba(15, 23, 42, 0.45)',
            borderBottom: '3px solid rgba(15, 23, 42, 0.45)',
          }}
        >
          {/* Official college template header at top */}
          <div className="shrink-0 relative z-20 w-full bg-white">
            <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
          </div>

          {/* Clean college campus photo untouched in the middle */}
          <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-slate-900">
            <img
              src={backCoverSrc}
              alt={`${COLLEGE_INFO.name} back cover`}
              loading="lazy"
              draggable={false}
              className="thankyou-bg-exact w-full h-full block"
              style={{
                objectFit: 'cover',
                objectPosition: `${bfx}% ${bfy}%`,
              }}
            />
            {/* Hard-cover right spine strip (~2% width) & subtle gloss highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10"
              style={{
                width: '4.5%',
                background:
                  'linear-gradient(270deg, rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.16) 38%, rgba(255,255,255,0.18) 54%, rgba(255,255,255,0.04) 75%, transparent 100%)',
              }}
            />
            {(showBackCoverChip || showBackCoverAbout || (showBackCoverQr && qrDataUrl)) && (
              <div className="absolute inset-x-0 bottom-4 z-20 flex items-end justify-center gap-3 px-4">
                {(showBackCoverChip || showBackCoverAbout) && (
                  <div
                    className="rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 shadow-lg max-w-[330px]"
                    style={{ background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(6px)' }}
                  >
                    <div className="w-10 rounded bg-white p-0.5 border border-slate-200 shrink-0">
                      <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[10px]" style={{ color: '#1F2A44', fontFamily: TYPO.headingFont }}>
                        {COLLEGE_INFO.name}
                      </div>
                      {showBackCoverAbout && (
                        <div className="text-[8px] leading-snug text-slate-600 mt-0.5">
                          {COLLEGE_INFO.status}. {COLLEGE_INFO.addressLine1}, {COLLEGE_INFO.addressLine2}.
                        </div>
                      )}
                      <div className="text-[8.5px] font-semibold mt-0.5" style={{ color: '#0E7C7B' }}>
                        {COLLEGE_INFO.website}
                      </div>
                    </div>
                  </div>
                )}
                {showBackCoverQr && qrDataUrl && (
                  <div
                    className="rounded-xl p-2 flex flex-col items-center shadow-lg shrink-0"
                    style={{ background: 'rgba(255,255,255,0.94)', backdropFilter: 'blur(6px)' }}
                  >
                    <img src={qrDataUrl} alt="Scan to open this magazine" className="w-14 h-14 block" />
                    <span className="mt-1 font-bold uppercase tracking-wider text-center" style={{ fontSize: 6.5, color: '#1F2A44' }}>
                      Scan to open
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom matching curved orange college-template line */}
          <div className="shrink-0 relative z-20 w-full bg-white">
            <OrangeTemplateCurve compact position="bottom" />
          </div>
        </div>
      ),
    },
  ];

  return pageDefs;
}
