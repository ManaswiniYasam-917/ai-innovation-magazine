import React from 'react';
import {
  AlertCircle,
  Cpu,
  Layers,
  Lightbulb,
  Maximize2,
  Users,
  BookOpenCheck,
} from 'lucide-react';
import { COLLEGE_INFO } from '../data/college';
import { CollegeHeaderBanner, OrangeTemplateCurve } from './CollegeHeaderBanner';
import { CollegeLogo } from './CollegeLogo';
import { extractExecutiveSnapshot } from '../utils/snapshot';
import {
  FOOTER_GAP_TOP,
  HEADER_GAP_BOTTOM,
  PAGE_HEIGHT,
  PAGE_PAD_BOTTOM,
  PAGE_PAD_TOP,
  PAGE_PAD_X,
  PAGE_WIDTH,
  TYPO,
  buildContentBlocks,
  paginateBlocks,
} from '../utils/paginator';

const SECTION_META = [
  { key: 'abstract', label: 'Abstract', desc: 'Executive project summary, purpose, approach & outcome' },
  { key: 'introduction', label: 'Introduction', desc: 'Background, problem statement, motivation & objectives' },
  { key: 'architecture', label: 'Block Diagram / Architecture', desc: 'System components, workflow & data flow diagrams' },
  { key: 'algorithm', label: 'Algorithm / Proposed Model', desc: 'Working steps, input processing & core methodology' },
  { key: 'results', label: 'Results', desc: 'Observations, evaluation metrics & comparison table' },
  { key: 'applications', label: 'Real-Time Applications', desc: 'Practical deployment areas & real-world use cases' },
  { key: 'conclusion', label: 'Conclusion', desc: 'Summary of findings & possible future enhancements' },
  { key: 'screenshots', label: 'Project Screenshots & Gallery', desc: 'Application interfaces & output visual captures' },
  { key: 'references', label: 'References', desc: 'Citations & source papers referenced in the project' },
];

const stopFlipPropagation = (e) => {
  e.stopPropagation();
};

function ClickableFigure({ figure, onZoomFigure, compact = false }) {
  const wPct = figure.widthPct || 100;
  const maxH = figure.clampedMaxHeight || figure.maxHeight || TYPO.figureMaxHeight;

  return (
    <figure
      className="mx-auto print-figure-atomic"
      style={{
        width: `${wPct}%`,
        margin: 0,
        pageBreakInside: 'avoid',
        breakInside: 'avoid',
      }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          onZoomFigure?.(figure);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onZoomFigure?.(figure);
          }
        }}
        onMouseDown={stopFlipPropagation}
        onPointerDown={stopFlipPropagation}
        title="Click to enlarge diagram"
        className="group relative bg-white overflow-hidden cursor-zoom-in transition-shadow hover:shadow-md"
        style={{
          border: '1px solid #E2E8F0',
          borderRadius: 8,
          boxShadow: '0 2px 10px -4px rgba(15, 23, 42, 0.08)',
          padding: figure.deviceFrame ? 0 : compact ? 6 : 12,
        }}
      >
        {/* Optional sleek browser/device frame top bar for screenshot gallery */}
        {figure.deviceFrame && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 border-b border-slate-200">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="ml-2 text-[8.5px] text-slate-400 truncate font-medium">
              {figure.alt || 'Screenshot'}
            </span>
          </div>
        )}

        <div className={figure.deviceFrame ? 'p-1.5 bg-white' : ''}>
          <img
            src={figure.src}
            alt={figure.alt || figure.caption || 'Project figure'}
            loading="lazy"
            draggable={false}
            style={{
              width: '100%',
              height: 'auto',
              maxHeight: `${compact ? (figure.clampedMaxHeight || 225) : maxH}px`,
              objectFit: 'contain',
              display: 'block',
              margin: '0 auto',
              imageRendering: 'auto',
              filter: 'contrast(1.06) saturate(1.07) brightness(1.01)',
              backgroundColor: '#FFFFFF',
            }}
          />
        </div>

        {/* Discoverable hover badge top-right */}
        <span className="print:hidden opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/78 text-white text-[9px] font-semibold backdrop-blur-sm shadow">
          <Maximize2 className="w-2.5 h-2.5" />
          Zoom to read
        </span>
      </div>

      {figure.caption && (
        <figcaption
          style={{
            fontFamily: TYPO.bodyFont,
            fontSize: compact ? '9px' : '10px',
            color: '#64748b',
            marginTop: 5,
            textAlign: 'center',
            lineHeight: 1.35,
          }}
        >
          {figure.caption}
        </figcaption>
      )}
    </figure>
  );
}

function FlowBlock({ block, onZoomFigure }) {
  const isTop = Boolean(block.isTopOfPage);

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
                width: 22,
                height: 22,
                fontSize: 11,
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
          <div
            style={{
              fontFamily: TYPO.bodyFont,
              fontSize: `${TYPO.subLabelSizePx}px`,
              lineHeight: 1.35,
              marginTop: 3,
              fontWeight: 700,
              fontStyle: 'normal',
              color: '#0E7C7B',
            }}
          >
            {block.subtitle}
          </div>
        )}
        <div
          style={{
            width: 48,
            height: 2,
            margin: '5px auto 0',
            backgroundColor: '#F26522',
          }}
        />
      </div>
    );
  }

  if (block.type === 'subheading') {
    return (
      <div
        style={{
          paddingTop: isTop ? 0 : TYPO.subheadingGapTop,
          paddingBottom: TYPO.subheadingGapBottom,
        }}
      >
        <h3
          style={{
            fontFamily: TYPO.headingFont,
            fontWeight: 800,
            fontStyle: 'normal',
            fontSize: `${TYPO.subHeadingSizePx}px`,
            lineHeight: 1.32,
            color: '#0F172A',
            paddingLeft: 9,
            borderLeft: '3.5px solid #0E7C7B',
            margin: 0,
          }}
        >
          {block.text}
        </h3>
      </div>
    );
  }

  if (block.type === 'paragraph') {
    const isDrop = Boolean(block.isDropCap && !block.isPlaceholder);
    return (
      <div style={{ paddingBottom: TYPO.paraGapBottom }}>
        <p
          className={isDrop ? 'magazine-drop-cap' : ''}
          style={{
            fontFamily: TYPO.bodyFont,
            fontSize: `${TYPO.bodySizePx}px`,
            lineHeight: TYPO.bodyLineHeight,
            color: block.isPlaceholder ? '#64748b' : '#1e293b',
            textAlign: block.isPlaceholder ? 'left' : 'justify',
            hyphens: block.isPlaceholder ? 'none' : 'auto',
            WebkitHyphens: block.isPlaceholder ? 'none' : 'auto',
            fontStyle: block.isPlaceholder ? 'italic' : 'normal',
            padding: block.isPlaceholder ? '10px 12px' : 0,
            border: block.isPlaceholder ? '1px dashed #cbd5e1' : 'none',
            borderRadius: block.isPlaceholder ? 8 : 0,
            backgroundColor: block.isPlaceholder ? '#f8fafc' : 'transparent',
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
          className="relative"
          style={{
            margin: 0,
            padding: '10px 30px 10px 14px',
            borderLeft: '3px solid #0E7C7B',
            backgroundColor: 'rgba(14, 124, 123, 0.045)',
            borderRadius: '0 8px 8px 0',
            fontFamily: TYPO.headingFont,
            fontStyle: 'italic',
            fontSize: '13.5px',
            lineHeight: 1.46,
            color: '#1F2A44',
          }}
        >
          {block.text}
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 10,
              top: 2,
              fontSize: 32,
              lineHeight: 1,
              color: 'rgba(14, 124, 123, 0.35)',
              fontFamily: 'Georgia, serif',
            }}
          >
            ”
          </span>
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
        <span
          style={{
            minWidth: block.ordered ? 18 : 10,
            fontWeight: 700,
            color: '#0E7C7B',
            flexShrink: 0,
          }}
        >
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

  if (block.type === 'callout') {
    return (
      <div style={{ paddingBottom: TYPO.calloutGapBottom }}>
        <div
          style={{
            padding: '8px 11px',
            border: '1px solid #fcd34d',
            backgroundColor: 'rgba(254, 243, 199, 0.55)',
            borderRadius: 8,
            fontFamily: TYPO.bodyFont,
            fontSize: '11px',
            lineHeight: 1.45,
            color: '#78350f',
          }}
        >
          {block.title && <strong>{block.title} </strong>}
          {block.text}
        </div>
      </div>
    );
  }

  if (block.type === 'placeholderDiag') {
    return (
      <div style={{ paddingBottom: TYPO.figureGapBottom }}>
        <div
          style={{
            height: 110,
            border: '1px dashed #94a3b8',
            backgroundColor: '#f8fafc',
            borderRadius: 8,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '0 14px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontFamily: TYPO.bodyFont,
              fontSize: 11,
              fontWeight: 700,
              color: '#1F2A44',
            }}
          >
            <span style={{ padding: '5px 12px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 6 }}>
              Input
            </span>
            <span style={{ color: '#F26522' }}>→</span>
            <span style={{ padding: '5px 12px', background: '#fff', border: '1px solid #0E7C7B', borderRadius: 6, color: '#0E7C7B' }}>
              Processing Model
            </span>
            <span style={{ color: '#F26522' }}>→</span>
            <span style={{ padding: '5px 12px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: 6 }}>
              Output
            </span>
          </div>
          <span style={{ fontSize: 9.5, color: '#64748b', fontFamily: TYPO.bodyFont }}>
            Upload your actual block diagram or architecture image when adding a project.
          </span>
        </div>
      </div>
    );
  }

  if (block.type === 'figure') {
    return (
      <div style={{ paddingBottom: TYPO.figureGapBottom }}>
        <ClickableFigure figure={block} onZoomFigure={onZoomFigure} />
      </div>
    );
  }

  if (block.type === 'galleryRow') {
    return (
      <div
        style={{
          paddingBottom: TYPO.figureGapBottom,
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 12,
        }}
      >
        {block.items.map((it) => (
          <ClickableFigure
            key={it.figKey}
            figure={{ ...it, widthPct: 100, deviceFrame: true, clampedMaxHeight: block.clampedMaxHeight }}
            onZoomFigure={onZoomFigure}
            compact
          />
        ))}
      </div>
    );
  }

  if (block.type === 'table') {
    return (
      <div style={{ paddingBottom: TYPO.tableGapBottom }}>
        <div
          style={{
            border: '1px solid #cbd5e1',
            borderRadius: 8,
            overflow: 'hidden',
            backgroundColor: '#ffffff',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontFamily: TYPO.bodyFont,
              fontSize: '10.8px',
              lineHeight: 1.4,
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#1F2A44', color: '#ffffff' }}>
                {block.headers.map((h, hi) => (
                  <th
                    key={hi}
                    style={{
                      padding: '6px 9px',
                      textAlign: 'left',
                      fontWeight: 700,
                      borderBottom: '1px solid #cbd5e1',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri} style={{ backgroundColor: ri % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      style={{
                        padding: '5px 9px',
                        color: '#1e293b',
                        borderBottom: ri === block.rows.length - 1 ? 'none' : '1px solid #e2e8f0',
                      }}
                    >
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

function FixedBookPage({
  customLogoSrc,
  projectTitle,
  pageNumber,
  totalPages,
  pageWidth = PAGE_WIDTH,
  watermark = true,
  children,
}) {
  return (
    <div
      className="flip-page-content magazine-paper-texture flex flex-col relative"
      style={{
        width: `${pageWidth}px`,
        height: `${PAGE_HEIGHT}px`,
        padding: 0,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {/* Subtle 4% opacity college logo watermark centered behind content */}
      {watermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
          style={{ opacity: 0.04 }}
        >
          <div style={{ width: 290 }}>
            <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
          </div>
        </div>
      )}

      {/* Fixed edge-to-edge official college template header on EVERY page */}
      <div className="shrink-0 relative z-20 w-full bg-white" style={{ marginBottom: `${HEADER_GAP_BOTTOM}px` }}>
        <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
      </div>

      {/* Main page content area + footer */}
      <div
        className="flex-1 min-h-0 flex flex-col justify-between relative z-10"
        style={{
          paddingLeft: `${PAGE_PAD_X}px`,
          paddingRight: `${PAGE_PAD_X}px`,
          paddingTop: '2px',
          paddingBottom: `${PAGE_PAD_BOTTOM}px`,
        }}
      >
        <div
          className="flex-1 min-h-0 overflow-hidden relative z-10"
          onMouseDown={stopFlipPropagation}
          onPointerDown={stopFlipPropagation}
          onTouchStart={stopFlipPropagation}
          onClick={stopFlipPropagation}
        >
          {children}
        </div>

        {/* Footer folio */}
        <div
          className="shrink-0 relative z-10 flex items-center justify-between border-t border-slate-200/85"
          style={{
            marginTop: `${FOOTER_GAP_TOP}px`,
            paddingTop: '6px',
            fontSize: '9.5px',
            fontFamily: TYPO.bodyFont,
            color: '#64748b',
          }}
        >
          <span className="truncate max-w-[70%]">{projectTitle}</span>
        <span style={{ fontWeight: 700, color: '#1F2A44' }}>
          Page {pageNumber} of {totalPages}
        </span>
      </div>
    </div>
    {/* Bottom matching curved orange college-template line */}
    <div className="shrink-0 relative z-20 w-full bg-white">
      <OrangeTemplateCurve compact position="bottom" />
    </div>
  </div>
  );
}

/**
 * Generates the complete executive Digital Project Magazine pages (ALWAYS two-page spreads):
 *   Page 1 (Left of Spread 1):  Uncropped Poster Cover + blurred darkened copy behind + ZERO overlay text
 *   Page 2 (Right of Spread 1): Clean white Title Page (label, large navy serif title, rule, pills, team, QR)
 *   Page 3 (Left of Spread 2):  Contents of Presentation (dotted leaders, descriptions, About This Document)
 *   Page 4 (Right of Spread 2): Executive Snapshot ("At a Glance" — strictly document-grounded facts)
 *   Pages 5..N-1:               Continuous-flow document stream (zero forced section breaks, zero "(cont.)")
 *   Page N:                     Full-Bleed Executive "Thank You" Closing Page
 */
export function buildProjectPages(project, customLogoSrc, options = {}) {
  const {
    onUploadProjectLogo,
    onSetThankYouBg,
    editMode = false,
    paginatedResult,
    onZoomFigure,
    qrDataUrl,
    imageMetrics = {},
    pageWidth = PAGE_WIDTH,
  } = options;

  const students = Array.isArray(project.students)
    ? project.students.filter(Boolean)
    : String(project.studentsText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

  const contentBlocks = buildContentBlocks(project, imageMetrics);
  const measured =
    paginatedResult ||
    (typeof document !== 'undefined'
      ? paginateBlocks(contentBlocks, {
          contentWidth: pageWidth - PAGE_PAD_X * 2,
          maxHeight: 505,
          imageMetrics,
          startPageNumber: 5,
        })
      : { pages: [], sectionPages: {}, metrics: [] });

  const flowPages = measured.pages || [];
  const sectionPages = measured.sectionPages || {};

  const presentSectionKeys = new Set(
    contentBlocks.filter((b) => b.type === 'heading').map((b) => b.sectionKey)
  );
  const tocEntries = SECTION_META.filter((m) => presentSectionKeys.has(m.key));
  const snapshot = extractExecutiveSnapshot(project);

  const pageDefs = [];

  // ==================== PAGE 1 (LEFT OF SPREAD 1): UNCROPPED POSTER — ZERO OVERLAY TEXT ====================
  pageDefs.push({
    label: 'Poster',
    render: () => {
      const heroSrc = project.coverLogo || project.thumbnail;
      const canChangeLogo = Boolean(onUploadProjectLogo) && !project.isTemplateGuide;

      return (
        <div
          className="flip-page-content cover-hover-zone flex flex-col bg-[#0f172a] overflow-hidden select-none"
          style={{ width: `${pageWidth}px`, height: `${PAGE_HEIGHT}px`, padding: 0 }}
        >
          {/* Solid white official college header strip pinned at top */}
          <div className="shrink-0 bg-white border-b border-black z-20">
            <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
          </div>

          {/* Remaining page area: edge-to-edge blurred copy behind + WHOLE sharp poster (object-fit: contain) */}
          <div className="relative flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center bg-[#0f172a]">
            {heroSrc ? (
              <>
                <img
                  src={heroSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    filter: 'blur(30px) brightness(0.6)',
                    transform: 'scale(1.2)',
                  }}
                />
                <img
                  src={heroSrc}
                  alt={`${project.title} poster`}
                  draggable={false}
                  style={{
                    position: 'relative',
                    zIndex: 10,
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    objectPosition: 'center',
                    display: 'block',
                    imageRendering: 'auto',
                  }}
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-slate-200">
                <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-2xl mb-3">
                  🖼
                </div>
                <div className="text-sm font-semibold">No Project Poster Added Yet</div>
                <div className="text-xs text-slate-400 mt-1 max-w-[260px]">
                  Click Edit in the top bar to upload the full project poster.
                </div>
              </div>
            )}

            {/* Hover-only Change Cover button — never visible in reading view or PDF */}
            {canChangeLogo && (
              <button
                type="button"
                onMouseDown={stopFlipPropagation}
                onPointerDown={stopFlipPropagation}
                onClick={(e) => {
                  e.stopPropagation();
                  onUploadProjectLogo(project);
                }}
                className="print:hidden cover-edit-btn absolute top-3 right-3 z-30 px-2.5 py-1 rounded-md bg-slate-950/75 hover:bg-[#F26522] text-white text-[10px] font-semibold backdrop-blur-sm border border-white/25 transition-all"
              >
                Change Cover / Logo
              </button>
            )}
          </div>
          <div className="shrink-0 relative z-20 w-full">
            <OrangeTemplateCurve compact position="bottom" />
          </div>
        </div>
      );
    },
  });

  // ==================== PAGE 2 (RIGHT OF SPREAD 1): CLEAN WHITE TITLE PAGE ====================
  pageDefs.push({
    label: 'Title Page',
    render: (num, total) => {
      const titleSize =
        String(project.title || '').length > 68
          ? 28
          : String(project.title || '').length > 46
          ? 32
          : 38;

      return (
        <FixedBookPage
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          projectTitle={project.sourceFileName ? `Source: ${project.sourceFileName}` : COLLEGE_INFO.magazineTitle}
          pageNumber={num}
          totalPages={total}
        >
          <div className="h-full flex flex-col justify-between py-3 px-2">
            {/* Main Title Block */}
            <div className="my-auto">
              <div
                className="font-bold uppercase tracking-[0.22em]"
                style={{ fontSize: '11px', color: '#F26522', fontFamily: TYPO.bodyFont }}
              >
                PROJECT TITLE
              </div>

              <h1
                className="mt-2.5 font-bold"
                style={{
                  fontFamily: TYPO.headingFont,
                  fontSize: `${titleSize}px`,
                  lineHeight: 1.15,
                  color: '#1F2A44',
                  margin: '10px 0 0 0',
                }}
              >
                {project.title}
              </h1>

              {/* Short orange accent rule */}
              <div
                className="mt-5 mb-5"
                style={{ width: 72, height: 3.5, backgroundColor: '#F26522', borderRadius: 2 }}
              />

              {/* Category & Department Pills */}
              <div className="flex flex-wrap items-center gap-2 mb-6">
                {project.category && (
                  <span
                    className="px-3.5 py-1 rounded-full text-[11px] font-bold text-white uppercase tracking-wider"
                    style={{ backgroundColor: '#F26522' }}
                  >
                    {project.category}
                  </span>
                )}
                {project.department && (
                  <span
                    className="px-3.5 py-1 rounded-full text-[11px] font-bold text-white uppercase tracking-wider"
                    style={{ backgroundColor: '#0E7C7B' }}
                  >
                    {project.department}
                  </span>
                )}
              </div>

              {/* Metadata Grid: Presented By, Department, Academic Year, Guide */}
              <div className="space-y-4 border-t border-slate-200 pt-5">
                <div>
                  <div
                    className="font-bold uppercase tracking-[0.16em]"
                    style={{ fontSize: '9.5px', color: '#0E7C7B', fontFamily: TYPO.bodyFont }}
                  >
                    Presented By
                  </div>
                  <div
                    className="mt-1 font-semibold"
                    style={{ fontSize: '14px', color: '#1F2A44', fontFamily: TYPO.bodyFont }}
                  >
                    {students.length > 0 ? students.join('  ·  ') : '[Students name]  [Roll no.]'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div
                      className="font-bold uppercase tracking-[0.16em]"
                      style={{ fontSize: '9.5px', color: '#0E7C7B', fontFamily: TYPO.bodyFont }}
                    >
                      Department
                    </div>
                    <div className="mt-0.5 text-[13px] font-semibold" style={{ color: '#1F2A44' }}>
                      {project.department || 'Not specified'}
                    </div>
                  </div>

                  {project.academicYear && (
                    <div>
                      <div
                        className="font-bold uppercase tracking-[0.16em]"
                        style={{ fontSize: '9.5px', color: '#0E7C7B', fontFamily: TYPO.bodyFont }}
                      >
                        Academic Year
                      </div>
                      <div className="mt-0.5 text-[13px] font-semibold" style={{ color: '#1F2A44' }}>
                        {project.academicYear}
                      </div>
                    </div>
                  )}
                </div>

                {project.guide && (
                  <div>
                    <div
                      className="font-bold uppercase tracking-[0.16em]"
                      style={{ fontSize: '9.5px', color: '#0E7C7B', fontFamily: TYPO.bodyFont }}
                    >
                      Project Guide
                    </div>
                    <div className="mt-0.5 text-[13px] font-semibold" style={{ color: '#1F2A44' }}>
                      {project.guide}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Right QR Code */}
            <div className="shrink-0 flex items-end justify-between gap-4 pt-3">
              <div className="text-[10.5px] font-semibold" style={{ color: '#64748b' }}>
                {COLLEGE_INFO.name}
                <div className="text-[9.5px] font-normal text-slate-400">{COLLEGE_INFO.website}</div>
              </div>

              {qrDataUrl && (
                <div className="shrink-0 flex flex-col items-center bg-white border border-slate-200 rounded-lg p-1.5 shadow-sm">
                  <img src={qrDataUrl} alt="Scan to open magazine" className="w-[70px] h-[70px] block" />
                  <span
                    className="mt-0.5 font-bold uppercase tracking-wider"
                    style={{ fontSize: '7.5px', color: '#1F2A44' }}
                  >
                    Scan to open
                  </span>
                </div>
              )}
            </div>
          </div>
        </FixedBookPage>
      );
    },
  });

  // ==================== PAGE 2: RICH FILLED CONTENTS PAGE ====================
  pageDefs.push({
    label: 'Contents',
    render: (num, total) => (
      <FixedBookPage
        customLogoSrc={customLogoSrc}
        pageWidth={pageWidth}
        projectTitle={project.title}
        pageNumber={num}
        totalPages={total}
      >
        <div className="h-full flex flex-col justify-between">
          <div>
            <div className="text-center mb-2">
              <h2
                className="font-bold text-[16.5px] tracking-wide uppercase"
                style={{ fontFamily: TYPO.headingFont, color: '#1F2A44' }}
              >
                CONTENTS OF PRESENTATION
              </h2>
              <p className="text-[9.2px] font-semibold" style={{ color: '#0E7C7B' }}>
                Official College Project Documentation Format
              </p>
              <div className="mx-auto mt-1 h-[2px] w-12" style={{ backgroundColor: '#F26522' }} />
            </div>

            <div className="space-y-1.5">
              {/* Executive Snapshot Entry */}
              <div className="flex items-start gap-2.5">
                <span
                  className="w-5 h-5 rounded-full font-bold text-[10px] flex items-center justify-center shrink-0 text-white mt-0.5"
                  style={{ backgroundColor: '#F26522', fontFamily: TYPO.headingFont }}
                >
                  ★
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span
                      className="text-[12.5px] font-bold whitespace-nowrap leading-tight"
                      style={{ fontFamily: TYPO.headingFont, color: '#1F2A44' }}
                    >
                      At a Glance (Executive Snapshot)
                    </span>
                    <span className="flex-1 border-b border-dotted border-slate-300" />
                    <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: '#F26522' }}>
                      p. 4
                    </span>
                  </div>
                  <div className="text-[8.8px] text-slate-500 leading-tight">
                    Problem, solution, key modules, tech stack & target users
                  </div>
                </div>
              </div>

              {/* Section entries with dotted leaders and compact one-line descriptions */}
              {tocEntries.map((entry, idx) => (
                <div key={entry.key} className="flex items-start gap-2.5">
                  <span
                    className="w-5 h-5 rounded-full font-bold text-[10px] flex items-center justify-center shrink-0 text-white mt-0.5"
                    style={{
                      backgroundColor: idx % 2 === 0 ? '#1F2A44' : '#0E7C7B',
                      fontFamily: TYPO.headingFont,
                    }}
                  >
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span
                        className="text-[12.5px] font-bold whitespace-nowrap truncate leading-tight"
                        style={{ fontFamily: TYPO.headingFont, color: '#1F2A44' }}
                      >
                        {entry.label}
                      </span>
                      <span className="flex-1 border-b border-dotted border-slate-300 min-w-[12px]" />
                      <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: '#F26522' }}>
                        p. {sectionPages[entry.key] || 5}
                      </span>
                    </div>
                    <div className="text-[8.8px] text-slate-500 leading-tight truncate">{entry.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* About This Document Card fills bottom area cleanly without clipping */}
          <div
            className="shrink-0 mt-2 rounded-lg p-2.5 border border-slate-200 bg-slate-50/95"
            style={{ borderLeft: '4px solid #1F2A44' }}
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em]" style={{ color: '#0E7C7B' }}>
                <BookOpenCheck className="w-3.5 h-3.5" style={{ color: '#F26522' }} />
                About This Document
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200" style={{ color: '#1F2A44' }}>
                {total} Pages
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[9.5px] leading-snug">
              <div className="truncate">
                <span className="text-slate-400 font-semibold">Project: </span>
                <span className="text-slate-800 font-semibold">{project.title}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-400 font-semibold">Department: </span>
                <span className="text-slate-800 font-semibold">{project.department || 'Not specified'}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-400 font-semibold">Format: </span>
                <span className="text-slate-800">Official College Project Format</span>
              </div>
              <div className="truncate">
                <span className="text-slate-400 font-semibold">Academic Year: </span>
                <span className="text-slate-800">{project.academicYear || '—'}</span>
              </div>
            </div>
          </div>
        </div>
      </FixedBookPage>
    ),
  });

  // ==================== PAGE 3: EXECUTIVE SNAPSHOT ("AT A GLANCE") ====================
  pageDefs.push({
    label: 'At a Glance',
    render: (num, total) => (
      <FixedBookPage
        customLogoSrc={customLogoSrc}
        pageWidth={pageWidth}
        projectTitle={project.title}
        pageNumber={num}
        totalPages={total}
      >
        <div className="h-full flex flex-col justify-between py-1">
          <div>
            <div className="text-center mb-4">
              <div
                className="inline-block text-[9px] font-bold uppercase tracking-[0.2em] mb-0.5"
                style={{ color: '#F26522' }}
              >
                Executive Snapshot
              </div>
              <h2
                className="font-bold text-[19px] tracking-wide uppercase"
                style={{ fontFamily: TYPO.headingFont, color: '#1F2A44' }}
              >
                AT A GLANCE
              </h2>
              <p className="mt-0.5 text-[10px] font-semibold" style={{ color: '#0E7C7B' }}>
                Key highlights extracted directly from the project document
              </p>
              <div className="mx-auto mt-1.5 h-[2.5px] w-14" style={{ backgroundColor: '#F26522' }} />
            </div>

            {/* Clean 2x2 Grid of Icon Cards */}
            <div className="grid grid-cols-2 gap-3.5">
              {/* Problem */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs" style={{ borderTop: '3px solid #F26522' }}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-orange-50" style={{ color: '#F26522' }}>
                    <AlertCircle className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-[12px] uppercase tracking-wide" style={{ color: '#1F2A44', fontFamily: TYPO.headingFont }}>
                    Problem Statement
                  </h3>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-700">
                  {snapshot.problem || 'Problem statement not explicitly provided in source text.'}
                </p>
              </div>

              {/* Solution */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs" style={{ borderTop: '3px solid #0E7C7B' }}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-teal-50" style={{ color: '#0E7C7B' }}>
                    <Lightbulb className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-[12px] uppercase tracking-wide" style={{ color: '#1F2A44', fontFamily: TYPO.headingFont }}>
                    Proposed Solution
                  </h3>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-700">
                  {snapshot.solution || 'Solution details available inside the following sections.'}
                </p>
              </div>

              {/* Key Modules */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs" style={{ borderTop: '3px solid #1F2A44' }}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100" style={{ color: '#1F2A44' }}>
                    <Layers className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-[12px] uppercase tracking-wide" style={{ color: '#1F2A44', fontFamily: TYPO.headingFont }}>
                    Key Sections & Modules
                  </h3>
                </div>
                <ul className="space-y-1.5">
                  {snapshot.modules.length > 0 ? (
                    snapshot.modules.map((mod, i) => (
                      <li key={mod + i} className="flex items-center gap-2 text-[10.8px] text-slate-700">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: i % 2 === 0 ? '#F26522' : '#0E7C7B' }} />
                        <span className="truncate">{mod}</span>
                      </li>
                    ))
                  ) : (
                    <li className="text-[10.5px] text-slate-400 italic">See sections in Contents</li>
                  )}
                </ul>
              </div>

              {/* Target Users / Domain */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs" style={{ borderTop: '3px solid #4338ca' }}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-700">
                    <Users className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-[12px] uppercase tracking-wide" style={{ color: '#1F2A44', fontFamily: TYPO.headingFont }}>
                    Target Users & Scope
                  </h3>
                </div>
                {snapshot.targetUsers.length > 0 ? (
                  <ul className="space-y-1.5">
                    {snapshot.targetUsers.map((u) => (
                      <li key={u} className="flex items-center gap-2 text-[10.8px] text-slate-700">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-indigo-500" />
                        <span>{u}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[10.8px] leading-relaxed text-slate-600">
                    Domain: <strong>{project.category || 'Academic Research'}</strong>
                    {project.department ? ` · ${project.department}` : ''}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Technology Stack chips (rendered only if real tech terms exist in the document) */}
          {snapshot.techStack.length > 0 ? (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/85 p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] mb-2" style={{ color: '#1F2A44' }}>
                <Cpu className="w-3.5 h-3.5" style={{ color: '#0E7C7B' }} />
                Technologies Mentioned in Document
              </div>
              <div className="flex flex-wrap gap-1.5">
                {snapshot.techStack.map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-slate-200 shadow-xs"
                    style={{ color: '#1F2A44' }}
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-2.5 text-center text-[10px] text-slate-500">
              All items on this page are auto-derived strictly from the uploaded document text — no invented statistics or claims.
            </div>
          )}
        </div>
      </FixedBookPage>
    ),
  });

  // ==================== PAGES 5..N-1: CONTINUOUS FLOW CONTENT PAGES ====================
  flowPages.forEach((fp, idx) => {
    const firstHeading = fp.items.find((it) => it.type === 'heading');
    const firstItem = fp.items[0];
    const pageLabel = firstHeading
      ? firstHeading.title
      : firstItem?.sectionKey
      ? `${firstItem.sectionKey.charAt(0).toUpperCase()}${firstItem.sectionKey.slice(1)}`
      : `Page ${idx + 5}`;

    pageDefs.push({
      label: pageLabel,
      render: (num, total) => (
        <FixedBookPage
          customLogoSrc={customLogoSrc}
          pageWidth={pageWidth}
          projectTitle={project.title}
          pageNumber={num}
          totalPages={total}
        >
          <div>
            {fp.items.map((block, bi) => (
              <FlowBlock key={`${idx}-${bi}`} block={block} onZoomFigure={onZoomFigure} />
            ))}
          </div>
        </FixedBookPage>
      ),
    });
  });

  // ==================== FINAL PAGE(S): THANK YOU (with exact college template & campus background by default) ====================
  const thankYouBg =
    project.thankYouBg === 'none'
      ? ''
      : project.thankYouBg || '/images/campus-thankyou.jpg';
  const thankYouFocalX = project.thankYouFocalX ?? 50;
  const thankYouFocalY = project.thankYouFocalY ?? 45;
  const panelAlign = project.thankYouPanelAlign || 'left';
  const glassTone = project.thankYouTone === 'dark' ? 'dark' : 'light';
  const canEditBg = Boolean(editMode && onSetThankYouBg && !project.isTemplateGuide);

  // If Thank-You lands on an even 0-based index (left page of a two-page spread),
  // add a matching right-hand Back Cover so the background spans BOTH pages continuously.
  const isThankYouOnLeftPage = pageDefs.length % 2 === 0;
  const spanBothPages = Boolean(thankYouBg && isThankYouOnLeftPage);

  const alignJustify =
    panelAlign === 'right'
      ? 'flex-end'
      : panelAlign === 'center'
      ? 'center'
      : 'flex-start';

  const alignText =
    panelAlign === 'right' ? 'right' : panelAlign === 'center' ? 'center' : 'left';

  pageDefs.push({
    label: 'Thank You',
    render: (num, total, renderOpts = {}) => {
      const effectiveSpan = spanBothPages && !renderOpts.singlePage;
      // No custom background uploaded -> keep exact current plain executive Thank-You design
      if (!thankYouBg) {
        const heroSrc = project.coverLogo || project.thumbnail;
        return (
          <div
            className="flip-page-content cover-hover-zone relative overflow-hidden flex flex-col justify-between bg-[#0f172a]"
            style={{ width: `${pageWidth}px`, height: `${PAGE_HEIGHT}px` }}
          >
            {/* Solid white official college header strip mandatory */}
            <div className="shrink-0 bg-white border-b border-black z-30">
              <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
            </div>

            {heroSrc ? (
              <img
                src={heroSrc}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-25"
                style={{
                  objectPosition: `${project.coverFocalX ?? 50}% ${project.coverFocalY ?? 50}%`,
                }}
              />
            ) : null}

            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 25% 25%, rgba(242,101,34,0.22), transparent 50%), radial-gradient(circle at 75% 80%, rgba(14,124,123,0.26), transparent 52%), linear-gradient(155deg, rgba(15,23,42,0.86) 0%, rgba(31,42,68,0.92) 100%)',
              }}
            />

            {canEditBg && (
              <button
                type="button"
                onMouseDown={stopFlipPropagation}
                onPointerDown={stopFlipPropagation}
                onClick={(e) => {
                  e.stopPropagation();
                  onSetThankYouBg(project);
                }}
                className="print:hidden cover-edit-btn absolute top-[82px] right-4 z-40 px-2.5 py-1 rounded-md bg-slate-950/75 hover:bg-[#F26522] text-white text-[10px] font-semibold backdrop-blur-sm border border-white/25 transition-all"
              >
                Set Background Image
              </button>
            )}

            <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-10">
              <div className="w-20 rounded-lg bg-white p-1.5 shadow-lg mb-4">
                <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
              </div>

              <div className="h-[2.5px] w-16 mb-3" style={{ backgroundColor: '#F26522' }} />

              <h2
                className="font-bold text-white tracking-wider uppercase"
                style={{ fontFamily: TYPO.headingFont, fontSize: '40px', lineHeight: 1.05 }}
              >
                Thank You
              </h2>

              <p className="mt-2.5 text-[14px] font-medium text-slate-200 max-w-[440px] leading-relaxed">
                {project.title}
              </p>

              <div className="mt-4 px-5 py-3 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 text-white">
                <div className="text-[11px] font-semibold">
                  {students.length > 0 ? students.join('  ·  ') : '[Students name]  [Roll no.]'}
                </div>
                {project.guide && (
                  <div className="mt-1 text-[10.5px] text-orange-300">
                    Guide: {project.guide}
                  </div>
                )}
                <div className="mt-2 pt-2 border-t border-white/15 text-[10.5px] font-bold text-teal-200">
                  {COLLEGE_INFO.name}
                </div>
                <div className="text-[9.5px] text-slate-300">{COLLEGE_INFO.website}</div>
              </div>

              {qrDataUrl && (
                <div className="mt-4 flex flex-col items-center bg-white rounded-lg p-1.5 shadow-lg">
                  <img src={qrDataUrl} alt="Scan to open magazine" className="w-16 h-16 block" />
                  <span className="mt-0.5 font-bold uppercase tracking-wider" style={{ fontSize: '7.5px', color: '#1F2A44' }}>
                    Scan to open
                  </span>
                </div>
              )}
            </div>

            <div className="relative z-10 px-6 pb-3 pt-2 border-t border-white/15 flex items-center justify-between text-[9px] text-slate-300">
              <span>{COLLEGE_INFO.magazineTitle} · End of Project Book</span>
              <span className="font-bold text-white">
                Page {num} of {total}
              </span>
            </div>
            <div className="shrink-0 relative z-20 w-full">
              <OrangeTemplateCurve compact position="bottom" />
            </div>
          </div>
        );
      }

      // Custom Thank-You background image uploaded -> crystal clear full-bleed photo behind glass panel!
      const isDarkGlass = glassTone === 'dark';
      return (
        <div
          className="flip-page-content cover-hover-zone relative overflow-hidden flex flex-col justify-between bg-slate-900"
          style={{ width: `${pageWidth}px`, height: `${PAGE_HEIGHT}px`, padding: 0 }}
        >
          {/* Fixed solid white official college header strip */}
          <div className="shrink-0 bg-white border-b border-black z-30">
            <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
          </div>

          {/* Image Area beneath header strip (spans seamlessly across both pages if on left of final spread) */}
          <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col justify-between">
            <img
              src={thankYouBg}
              alt={`${project.title} thank-you background`}
              loading="lazy"
              draggable={false}
              className="thankyou-bg-exact"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 0,
                width: effectiveSpan ? '200%' : '100%',
                maxWidth: 'none',
                height: '100%',
                objectFit: 'cover',
                objectPosition: `${thankYouFocalX}% ${thankYouFocalY}%`,
                zIndex: 0,
                imageRendering: 'auto',
              }}
            />

            {/* Subtle light readability gradient (max ~40% dark near bottom, never hides the photo!) */}
            <div
              aria-hidden="true"
              className="thankyou-bg-exact pointer-events-none absolute inset-0"
              style={{
                zIndex: 1,
                background:
                  'linear-gradient(to top, rgba(15,23,42,0.48) 0%, rgba(15,23,42,0.12) 45%, transparent 100%)',
              }}
            />

            {/* Edit-mode only hover button (never visible in reading view, presentation, or PDF) */}
            {canEditBg && (
              <button
                type="button"
                onMouseDown={stopFlipPropagation}
                onPointerDown={stopFlipPropagation}
                onClick={(e) => {
                  e.stopPropagation();
                  onSetThankYouBg(project);
                }}
                className="print:hidden cover-edit-btn absolute top-3 right-3 z-40 px-2.5 py-1 rounded-md bg-slate-950/75 hover:bg-[#F26522] text-white text-[10px] font-semibold backdrop-blur-sm border border-white/25 transition-all"
              >
                Set Background Image
              </button>
            )}

            {/* Glass panel positioned left / center / right so subject stays clearly visible */}
            <div
              className="relative z-10 flex-1 flex items-center px-6 py-4"
              style={{ justifyContent: alignJustify }}
            >
              <div
                className="rounded-2xl p-5 shadow-lg max-w-[390px] w-full"
                style={{
                  textAlign: alignText,
                  background: isDarkGlass ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.72)',
                  backdropFilter: 'blur(6px)',
                  WebkitBackdropFilter: 'blur(6px)',
                  border: isDarkGlass
                    ? '1px solid rgba(255, 255, 255, 0.28)'
                    : '1px solid rgba(255, 255, 255, 0.85)',
                  color: isDarkGlass ? '#FFFFFF' : '#1F2A44',
                }}
              >
                <div
                  className={`flex items-center gap-3 mb-3 ${
                    panelAlign === 'center'
                      ? 'justify-center'
                      : panelAlign === 'right'
                      ? 'justify-end'
                      : 'justify-start'
                  }`}
                >
                  <div className="w-14 rounded-md bg-white p-1 shadow-sm border border-slate-200/70">
                    <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
                  </div>
                  <div className="h-[3px] w-10 rounded-full" style={{ backgroundColor: '#F26522' }} />
                </div>

                <h2
                  className="font-bold tracking-wide uppercase"
                  style={{
                    fontFamily: TYPO.headingFont,
                    fontSize: '34px',
                    lineHeight: 1.05,
                    color: isDarkGlass ? '#FFFFFF' : '#1F2A44',
                    textShadow: isDarkGlass ? '0 2px 8px rgba(0,0,0,0.45)' : 'none',
                  }}
                >
                  Thank You
                </h2>

                <p
                  className="mt-2 text-[13px] font-semibold leading-snug"
                  style={{
                    color: isDarkGlass ? '#F8FAFC' : '#1F2A44',
                    textShadow: isDarkGlass ? '0 1px 6px rgba(0,0,0,0.45)' : 'none',
                  }}
                >
                  {project.title}
                </p>

                <div
                  className="mt-3 pt-2.5 text-[10.5px] space-y-0.5"
                  style={{
                    borderTop: isDarkGlass
                      ? '1px solid rgba(255,255,255,0.25)'
                      : '1px solid rgba(31,42,68,0.16)',
                  }}
                >
                  <div className="font-bold">
                    {students.length > 0 ? students.join('  ·  ') : '[Students name]  [Roll no.]'}
                  </div>
                  {project.guide && (
                    <div
                      className="font-semibold"
                      style={{ color: isDarkGlass ? '#FDBA74' : '#0E7C7B' }}
                    >
                      Guide: {project.guide}
                    </div>
                  )}
                  <div
                    className="pt-1 font-bold text-[10px]"
                    style={{ color: isDarkGlass ? '#99F6E4' : '#0E7C7B' }}
                  >
                    {COLLEGE_INFO.name}
                  </div>
                  <div
                    className="text-[9.5px]"
                    style={{ color: isDarkGlass ? '#E2E8F0' : '#334155' }}
                  >
                    {COLLEGE_INFO.website}
                  </div>
                </div>

                {qrDataUrl && (
                  <div
                    className={`mt-3 flex ${
                      panelAlign === 'center'
                        ? 'justify-center'
                        : panelAlign === 'right'
                        ? 'justify-end'
                        : 'justify-start'
                    }`}
                  >
                    <div className="inline-flex flex-col items-center bg-white rounded-lg p-1 shadow">
                      <img src={qrDataUrl} alt="Scan to open magazine" className="w-14 h-14 block" />
                      <span className="mt-0.5 font-bold uppercase tracking-wider" style={{ fontSize: '7px', color: '#1F2A44' }}>
                        Scan to open
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Subtle footer directly over soft gradient */}
            <div
              className="relative z-10 px-6 pb-2.5 pt-2 flex items-center justify-between text-[9px] font-medium text-white"
              style={{ textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}
            >
              <span>{COLLEGE_INFO.magazineTitle} · End of Project Book</span>
              <span className="font-bold">
                Page {num} of {total}
              </span>
            </div>
          </div>
          <div className="shrink-0 relative z-30 w-full">
            <OrangeTemplateCurve compact position="bottom" />
          </div>
        </div>
      );
    },
  });

  // Seamless right-hand continuation back cover when Thank-You sits on the left page of the final spread
  if (spanBothPages) {
    pageDefs.push({
      label: 'Back Cover',
      render: (num, total) => (
        <div
          className="flip-page-content relative overflow-hidden flex flex-col justify-between bg-slate-900"
          style={{ width: `${pageWidth}px`, height: `${PAGE_HEIGHT}px`, padding: 0 }}
        >
          {/* Fixed solid white official college header strip mandatory */}
          <div className="shrink-0 bg-white border-b border-black z-30">
            <CollegeHeaderBanner customLogoSrc={customLogoSrc} compact />
          </div>

          <div className="relative flex-1 min-h-0 w-full overflow-hidden flex flex-col justify-between">
            {/* Right half of the SAME continuous background image (left: -100%, width: 200%) */}
            <img
              src={thankYouBg}
              alt=""
              aria-hidden="true"
              loading="lazy"
              draggable={false}
              className="thankyou-bg-exact"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: '-100%',
                width: '200%',
                maxWidth: 'none',
                height: '100%',
                objectFit: 'cover',
                objectPosition: `${thankYouFocalX}% ${thankYouFocalY}%`,
                zIndex: 0,
                imageRendering: 'auto',
              }}
            />

            <div
              aria-hidden="true"
              className="thankyou-bg-exact pointer-events-none absolute inset-0"
              style={{
                zIndex: 1,
                background:
                  'linear-gradient(to top, rgba(15,23,42,0.44) 0%, transparent 45%)',
              }}
            />

            {/* Subtle college emblem watermark on bottom-right corner leaving campus view completely open */}
            <div className="relative z-10 flex-1 flex items-end justify-end p-6">
              <div
                className="rounded-xl p-2.5 flex items-center gap-2.5 shadow-md"
                style={{
                  background: 'rgba(255,255,255,0.76)',
                  backdropFilter: 'blur(6px)',
                  WebkitBackdropFilter: 'blur(6px)',
                  border: '1px solid rgba(255,255,255,0.85)',
                }}
              >
                <div className="w-12 rounded bg-white p-1 border border-slate-200">
                  <CollegeLogo customLogoSrc={customLogoSrc} className="w-full h-auto" />
                </div>
                <div className="text-left">
                  <div className="font-bold text-[10.5px]" style={{ color: '#1F2A44', fontFamily: TYPO.headingFont }}>
                    {COLLEGE_INFO.name}
                  </div>
                  <div className="text-[8.5px] font-semibold" style={{ color: '#0E7C7B' }}>
                    {COLLEGE_INFO.website}
                  </div>
                </div>
              </div>
            </div>

            <div
              className="relative z-10 px-6 pb-2.5 pt-2 flex items-center justify-between text-[9px] font-medium text-white"
              style={{ textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}
            >
              <span>{COLLEGE_INFO.magazineTitle}</span>
              <span className="font-bold">
                Page {num} of {total}
              </span>
            </div>
          </div>
          <div className="shrink-0 relative z-30 w-full">
            <OrangeTemplateCurve compact position="bottom" />
          </div>
        </div>
      ),
    });
  }

  return pageDefs;
}

export function buildTocItems(pages, sectionPages, project) {
  const items = [
    { label: 'Poster Cover', pageIndex: 0 },
    { label: 'Title Page', pageIndex: 1 },
    { label: 'Contents', pageIndex: 2 },
    { label: 'At a Glance', pageIndex: 3 },
  ];

  const contentBlocks = buildContentBlocks(project);
  const presentKeys = new Set(
    contentBlocks.filter((b) => b.type === 'heading').map((b) => b.sectionKey)
  );
  SECTION_META.forEach((m, idx) => {
    if (presentKeys.has(m.key) && sectionPages[m.key]) {
      items.push({
        label: `${idx + 1}. ${m.label}`,
        pageIndex: sectionPages[m.key] - 1,
      });
    }
  });

  const tyIdx = pages.findIndex((p) => p.label === 'Thank You');
  items.push({ label: 'Thank You', pageIndex: tyIdx >= 0 ? tyIdx : Math.max(0, pages.length - 1) });
  return items;
}
