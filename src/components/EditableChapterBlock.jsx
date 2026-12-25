import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Crop,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { TYPO } from '../utils/paginator';
import { getDepartmentColor } from '../data/magazines';

function sanitizePastedHtml(html) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    // Remove junk Word/Google Docs tags and inline style bloat
    doc.querySelectorAll('script, style, meta, link, o\\:p').forEach((el) => el.remove());
    doc.querySelectorAll('*').forEach((el) => {
      el.removeAttribute('class');
      el.removeAttribute('id');
      el.removeAttribute('style');
    });
    return doc.body.innerHTML;
  } catch {
    return '';
  }
}

const INSERT_OPTIONS = [
  { type: 'paragraph', label: 'Paragraph' },
  { type: 'heading', label: 'Section Heading' },
  { type: 'subheading', label: 'Sub-heading' },
  { type: 'listItem', label: 'Bullet List', ordered: false },
  { type: 'listItem', label: 'Numbered List', ordered: true },
  { type: 'pullQuote', label: 'Quote' },
  { type: 'figure', label: 'Image / Figure' },
  { type: 'table', label: 'Table' },
  { type: 'divider', label: 'Divider' },
  { type: 'pageBreak', label: 'Page Break' },
];

export function EditableChapterBlock({
  chapterId,
  block,
  accentColor,
  editMode,
  selectedFigId,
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
  onZoomFigure,
}) {
  const [showInsertMenu, setShowInsertMenu] = useState(false);
  const replaceImgRef = useRef(null);
  const bannerImgRef = useRef(null);
  const authorImgRef = useRef(null);
  const idx = block.blockIndex;
  const isTop = Boolean(block.isTopOfPage);

  const handlePasteClean = (e) => {
    const html = e.clipboardData?.getData('text/html');
    if (html) {
      e.preventDefault();
      const cleaned = sanitizePastedHtml(html);
      if (cleaned) {
        try {
          document.execCommand('insertHTML', false, cleaned);
        } catch {
          document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') || '');
        }
      }
    }
  };

  if (block.type === 'chapterOpener') {
    const chNum = String(block.chapterNumber || 1).padStart(2, '0');
    const deptColor = getDepartmentColor(block.department);
    return (
      <div
        className={editMode ? 'group relative rounded-md hover:ring-1 hover:ring-orange-300/80 p-1 -m-1 transition-all' : ''}
        style={{
          paddingTop: isTop ? 0 : 14,
          paddingBottom: 10,
          marginBottom: 8,
          borderBottom: `2px solid ${accentColor}`,
        }}
      >
        <input
          ref={bannerImgRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPickFigureImage?.(chapterId, 'opener-banner', f);
            e.target.value = '';
          }}
        />
        <input
          ref={authorImgRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPickFigureImage?.(chapterId, 'opener-author', f);
            e.target.value = '';
          }}
        />
        <div className="flex flex-wrap items-center gap-2 mb-1.5">
          <span
            className="font-bold leading-none"
            style={{ fontFamily: TYPO.headingFont, fontSize: 32, color: accentColor }}
          >
            {chNum}
          </span>
          {block.department && (
            <span className="px-2 py-0.5 text-[8.5px] font-bold text-white uppercase tracking-wider" style={{ backgroundColor: deptColor }}>
              {block.department}
            </span>
          )}
          {editMode && (
            <button
              type="button"
              onClick={() => bannerImgRef.current?.click()}
              className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-orange-100 text-[9px] font-bold text-slate-700"
            >
              <ImagePlus className="w-3 h-3 text-[#F26522]" />
              {block.coverSrc ? 'Change Banner' : 'Add Banner'}
            </button>
          )}
        </div>

        <h1
          contentEditable={editMode}
          suppressContentEditableWarning
          onPaste={handlePasteClean}
          onBlur={(e) => editMode && onEditOpener?.(chapterId, { title: e.currentTarget.innerText.trim() })}
          className={editMode ? 'outline-none focus:bg-orange-50/50 rounded px-0.5' : ''}
          style={{ fontFamily: TYPO.headingFont, fontWeight: 700, fontSize: 28, lineHeight: 1.12, color: '#1F2A44', margin: 0 }}
        >
          {block.title}
        </h1>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px]" style={{ fontFamily: TYPO.bodyFont, color: '#475569' }}>
          {(block.authorPhoto || editMode) && (
            <button
              type="button"
              disabled={!editMode}
              onClick={() => editMode && authorImgRef.current?.click()}
              title={editMode ? 'Upload author photo' : block.author}
              className={`w-6 h-6 rounded-full overflow-hidden border border-slate-300 bg-slate-100 shrink-0 flex items-center justify-center ${editMode ? 'cursor-pointer hover:border-[#F26522]' : 'cursor-default'}`}
            >
              {block.authorPhoto ? (
                <img src={block.authorPhoto} alt={block.author || 'Author'} className="w-full h-full object-cover" />
              ) : (
                <span className="text-[8.5px] font-bold text-slate-500">
                  {String(block.author || 'A').trim().charAt(0).toUpperCase()}
                </span>
              )}
            </button>
          )}
          {(block.author || editMode) && (
            <span>
              <strong style={{ color: '#1F2A44' }}>By:</strong>{' '}
              <span
                contentEditable={editMode}
                suppressContentEditableWarning
                onBlur={(e) => editMode && onEditOpener?.(chapterId, { author: e.currentTarget.innerText.trim() })}
                className={editMode ? 'outline-none focus:bg-orange-50/60 px-1 rounded border-b border-dashed border-slate-300' : ''}
              >
                {block.author || 'Add author & roll no.'}
              </span>
            </span>
          )}
          {(block.guide || editMode) && (
            <span>
              <strong style={{ color: '#0E7C7B' }}>Guide:</strong>{' '}
              <span
                contentEditable={editMode}
                suppressContentEditableWarning
                onBlur={(e) => editMode && onEditOpener?.(chapterId, { guide: e.currentTarget.innerText.trim() })}
                className={editMode ? 'outline-none focus:bg-orange-50/60 px-1 rounded border-b border-dashed border-slate-300' : ''}
              >
                {block.guide || 'Add guide'}
              </span>
            </span>
          )}
        </div>

        {/* At-a-Glance 4-Chip Strip (Problem, Solution, Technology, Users) */}
        {block.atAGlance && (
          (() => {
            const items = [
              ['problem', 'Problem', '#F26522'],
              ['solution', 'Solution', '#0E7C7B'],
              ['technology', 'Technology', '#1F2A44'],
              ['users', 'Users', '#4338ca'],
            ].filter(([k]) => editMode || Boolean(String(block.atAGlance[k] || '').trim()));
            if (!items.length) return null;
            return (
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {items.map(([k, lbl, col]) => (
                  <div
                    key={k}
                    className="rounded border border-slate-200/90 bg-slate-50/85 px-2 py-1 text-[8.8px] leading-snug"
                  >
                    <span className="font-bold uppercase tracking-wider mr-1" style={{ color: col }}>
                      {lbl}:
                    </span>
                    <span
                      contentEditable={editMode}
                      suppressContentEditableWarning
                      onBlur={(e) =>
                        editMode &&
                        onEditOpener?.(chapterId, {
                          atAGlance: { ...block.atAGlance, [k]: e.currentTarget.innerText.trim() },
                        })
                      }
                      className={editMode ? 'outline-none focus:bg-white px-0.5 rounded text-slate-700' : 'text-slate-700 line-clamp-2'}
                    >
                      {block.atAGlance[k] || (editMode ? `Add ${lbl.toLowerCase()}…` : '')}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()
        )}

        {block.coverSrc && (
          <div
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              if (!editMode) onZoomFigure?.({ src: block.coverSrc, caption: block.title, alt: block.title });
            }}
            className="group relative mt-2.5 border border-slate-200 bg-white overflow-hidden cursor-zoom-in p-1.5"
          >
            <img
              src={block.coverSrc}
              alt={`${block.title} banner`}
              loading="lazy"
              draggable={false}
              style={{ width: '100%', maxHeight: 200, objectFit: 'contain', display: 'block', margin: '0 auto', filter: 'contrast(1.06) saturate(1.06) brightness(1.01)' }}
            />
          </div>
        )}
      </div>
    );
  }

  const wrapWithEditGutter = (content) => {
    if (!editMode || idx === undefined) return content;
    return (
      <div className="group/blk relative rounded hover:ring-1 hover:ring-orange-300/80 transition-all">
        {/* Left hover controls: +, Move Up/Down, Duplicate, Delete */}
        <div className="opacity-0 group-hover/blk:opacity-100 focus-within:opacity-100 transition-opacity absolute -left-7 top-0 z-30 flex flex-col gap-0.5 bg-white border border-slate-200 rounded-md shadow-md p-0.5">
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowInsertMenu((v) => !v);
              }}
              className="p-0.5 rounded hover:bg-orange-50 text-[#F26522]"
              title="Insert block below"
            >
              <Plus className="w-3 h-3" />
            </button>
            {showInsertMenu && (
              <div
                className="absolute left-6 top-0 w-40 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-50 text-[10.5px] font-semibold text-slate-800"
                onClick={(e) => e.stopPropagation()}
              >
                {INSERT_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setShowInsertMenu(false);
                      onInsertBlock?.(chapterId, idx, opt);
                    }}
                    className="w-full text-left px-2.5 py-1 hover:bg-orange-50 hover:text-[#F26522]"
                  >
                    + {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" onClick={() => onMoveBlock?.(chapterId, idx, -1)} className="p-0.5 rounded hover:bg-slate-100 text-slate-600" title="Move up">
            <ArrowUp className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => onMoveBlock?.(chapterId, idx, 1)} className="p-0.5 rounded hover:bg-slate-100 text-slate-600" title="Move down">
            <ArrowDown className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => onDuplicateBlock?.(chapterId, idx)} className="p-0.5 rounded hover:bg-slate-100 text-slate-600" title="Duplicate">
            <Copy className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => onDeleteBlock?.(chapterId, idx)} className="p-0.5 rounded hover:bg-rose-50 text-rose-600" title="Delete block">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
        {content}
      </div>
    );
  };

  if (block.type === 'divider') {
    return wrapWithEditGutter(
      <div className="py-2">
        <div className="h-[1.5px] w-full" style={{ background: `linear-gradient(to right, transparent, ${accentColor}, transparent)` }} />
      </div>
    );
  }

  if (block.type === 'pageBreak') {
    return wrapWithEditGutter(
      editMode ? (
        <div className="py-1.5 flex items-center gap-2 text-[9px] font-bold uppercase tracking-widest text-orange-500">
          <span className="flex-1 border-t border-dashed border-orange-300" />
          Page Break
          <span className="flex-1 border-t border-dashed border-orange-300" />
        </div>
      ) : (
        <div style={{ height: 1 }} />
      )
    );
  }

  if (block.type === 'heading') {
    return wrapWithEditGutter(
      <div style={{ paddingTop: isTop ? 0 : TYPO.headingGapTopMidPage, paddingBottom: TYPO.headingGapBottom, textAlign: 'center' }}>
        <div className="inline-flex items-center gap-2">
          {block.sectionNumber && (
            <span className="inline-flex items-center justify-center rounded-full text-white font-bold shrink-0" style={{ width: 21, height: 21, fontSize: 10.5, backgroundColor: '#1F2A44', fontFamily: TYPO.headingFont }}>
              {block.sectionNumber}
            </span>
          )}
          <h2
            contentEditable={editMode}
            suppressContentEditableWarning
            onPaste={handlePasteClean}
            onBlur={(e) => editMode && onEditBlock?.(chapterId, idx, { title: e.currentTarget.innerText.trim() })}
            className={editMode ? 'outline-none focus:bg-orange-50/50 rounded px-1' : ''}
            style={{ fontFamily: TYPO.headingFont, fontWeight: 700, fontSize: `${TYPO.headingSizePx}px`, lineHeight: 1.22, letterSpacing: '0.03em', textTransform: 'uppercase', color: '#1F2A44', margin: 0 }}
          >
            {block.title}
          </h2>
        </div>
        {(block.subtitle || editMode) && (
          <div
            contentEditable={editMode}
            suppressContentEditableWarning
            onBlur={(e) => editMode && onEditBlock?.(chapterId, idx, { subtitle: e.currentTarget.innerText.trim() })}
            className={editMode ? 'outline-none focus:bg-orange-50/50 rounded px-1' : ''}
            style={{ fontFamily: TYPO.bodyFont, fontSize: `${TYPO.subLabelSizePx}px`, marginTop: 2, fontWeight: 700, fontStyle: 'normal', color: '#0E7C7B' }}
          >
            {block.subtitle || ''}
          </div>
        )}
        <div style={{ width: 46, height: 2, margin: '4px auto 0', backgroundColor: accentColor }} />
      </div>
    );
  }

  if (block.type === 'subheading') {
    return wrapWithEditGutter(
      <div style={{ paddingTop: isTop ? 0 : TYPO.subheadingGapTop, paddingBottom: TYPO.subheadingGapBottom }}>
        <h3
          contentEditable={editMode}
          suppressContentEditableWarning
          onPaste={handlePasteClean}
          onBlur={(e) => editMode && onEditBlock?.(chapterId, idx, { text: e.currentTarget.innerText.trim() })}
          className={editMode ? 'outline-none focus:bg-orange-50/50 rounded px-1' : ''}
          style={{ fontFamily: TYPO.headingFont, fontWeight: 800, fontStyle: 'normal', fontSize: `${TYPO.subHeadingSizePx}px`, lineHeight: 1.32, color: '#0F172A', paddingLeft: 9, borderLeft: `3.5px solid ${accentColor}`, margin: 0 }}
        >
          {block.text}
        </h3>
      </div>
    );
  }

  if (block.type === 'paragraph') {
    return wrapWithEditGutter(
      <div style={{ paddingBottom: TYPO.paraGapBottom }}>
        <p
          contentEditable={editMode}
          suppressContentEditableWarning
          onPaste={handlePasteClean}
          onBlur={(e) => {
            if (!editMode) return;
            const raw = e.currentTarget.innerText.trim();
            if (block.leadBold && raw.startsWith(block.leadBold)) {
              onEditBlock?.(chapterId, idx, { text: raw.slice(block.leadBold.length).trim() });
            } else {
              onEditBlock?.(chapterId, idx, { leadBold: '', text: raw });
            }
          }}
          className={`${block.isDropCap && !block.isPlaceholder && !editMode ? 'magazine-drop-cap' : ''} ${editMode ? 'outline-none focus:bg-orange-50/40 rounded px-0.5' : ''}`}
          style={{ fontFamily: TYPO.bodyFont, fontSize: `${TYPO.bodySizePx}px`, lineHeight: TYPO.bodyLineHeight, color: block.isPlaceholder ? '#64748b' : '#1e293b', textAlign: block.isPlaceholder ? 'left' : 'justify', hyphens: block.isPlaceholder ? 'none' : 'auto', margin: 0 }}
        >
          {block.leadBold && (
            <strong style={{ fontFamily: TYPO.headingFont, fontWeight: 800, fontStyle: 'normal', fontSize: `${TYPO.leadBoldSizePx}px`, color: '#0F172A' }}>
              {block.leadBold}{' '}
            </strong>
          )}
          {block.text}
        </p>
      </div>
    );
  }

  if (block.type === 'pullQuote') {
    return wrapWithEditGutter(
      <div style={{ paddingBottom: TYPO.pullQuoteGapBottom }}>
        <blockquote
          contentEditable={editMode}
          suppressContentEditableWarning
          onPaste={handlePasteClean}
          onBlur={(e) => editMode && onEditBlock?.(chapterId, idx, { text: e.currentTarget.innerText.trim() })}
          className={`relative ${editMode ? 'outline-none focus:bg-orange-50/40' : ''}`}
          style={{ margin: 0, padding: '9px 26px 9px 14px', borderLeft: `3.5px solid ${accentColor}`, backgroundColor: 'rgba(242, 101, 34, 0.055)', fontFamily: TYPO.headingFont, fontStyle: 'italic', fontSize: 13.5, lineHeight: 1.45, color: '#1F2A44' }}
        >
          {block.text}
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 8,
              top: 2,
              fontSize: 28,
              lineHeight: 1,
              color: accentColor,
              opacity: 0.45,
              fontFamily: 'Georgia, serif',
            }}
          >
            &rdquo;
          </span>
        </blockquote>
      </div>
    );
  }

  if (block.type === 'listItem') {
    return wrapWithEditGutter(
      <div style={{ paddingBottom: TYPO.listGapBottom, display: 'flex', alignItems: 'flex-start', gap: 7, paddingLeft: 4, fontFamily: TYPO.bodyFont, fontSize: `${TYPO.bodySizePx}px`, lineHeight: TYPO.bodyLineHeight, color: '#1e293b' }}>
        <span style={{ minWidth: block.ordered ? 18 : 10, fontWeight: 700, color: '#0E7C7B', flexShrink: 0 }}>
          {block.isContinuation ? '' : block.marker}
        </span>
        <span
          contentEditable={editMode}
          suppressContentEditableWarning
          onPaste={handlePasteClean}
          onBlur={(e) => {
            if (!editMode) return;
            const raw = e.currentTarget.innerText.trim();
            if (block.leadBold && raw.startsWith(block.leadBold)) {
              onEditBlock?.(chapterId, idx, { text: raw.slice(block.leadBold.length).trim() });
            } else {
              onEditBlock?.(chapterId, idx, { leadBold: '', text: raw });
            }
          }}
          className={editMode ? 'outline-none focus:bg-orange-50/40 rounded px-0.5 flex-1' : 'flex-1'}
          style={{ textAlign: 'justify', hyphens: 'auto' }}
        >
          {block.leadBold && !block.isContinuation && (
            <strong style={{ fontFamily: TYPO.headingFont, fontWeight: 800, fontStyle: 'normal', fontSize: `${TYPO.leadBoldSizePx}px`, color: '#0F172A' }}>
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
    const figKeyId = block.id || block.figKey || `fig-${idx}`;
    const isSelected = editMode && selectedFigId === figKeyId;
    const alignMargin = block.align === 'left' ? '0 auto 0 0' : block.align === 'right' ? '0 0 0 auto' : '0 auto';

    return wrapWithEditGutter(
      <figure style={{ width: `${wPct}%`, margin: alignMargin, paddingBottom: TYPO.figureGapBottom }}>
        <input
          ref={replaceImgRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPickFigureImage?.(chapterId, idx, f);
            e.target.value = '';
          }}
        />
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (editMode) onSelectFig?.(figKeyId);
            else onZoomFigure?.(block);
          }}
          className={`group relative bg-white overflow-hidden border p-1.5 ${
            isSelected ? 'border-[#F26522] ring-2 ring-orange-200' : 'border-slate-200'
          } ${editMode ? 'cursor-pointer' : 'cursor-zoom-in'}`}
        >
          <img
            src={block.src}
            alt={block.alt || block.caption || 'Figure'}
            loading="lazy"
            draggable={false}
            style={{ width: '100%', height: 'auto', maxHeight: maxH, objectFit: 'contain', display: 'block', margin: '0 auto', filter: 'contrast(1.06) saturate(1.07) brightness(1.01)' }}
          />
          {isSelected && (
            <div
              className="mt-1.5 pt-1.5 border-t border-slate-200 flex flex-wrap items-center justify-center gap-1 text-[9.5px] font-semibold"
              onClick={(e) => e.stopPropagation()}
            >
              <button type="button" onClick={() => replaceImgRef.current?.click()} className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200">
                Replace
              </button>
              <button type="button" onClick={() => onCropFigure?.(chapterId, idx, block.src)} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200">
                <Crop className="w-2.5 h-2.5" />
                Crop
              </button>
              <button type="button" onClick={() => onReEnhanceFigure?.(chapterId, idx, block.src)} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-orange-50 text-[#F26522] hover:bg-orange-100">
                <Sparkles className="w-2.5 h-2.5" />
                Enhance
              </button>
              {[100, 80, 60, 40].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onEditBlock?.(chapterId, idx, { widthPct: pct })}
                  className={`px-1.5 py-0.5 rounded ${wPct === pct ? 'bg-[#F26522] text-white' : 'bg-slate-100 text-slate-700'}`}
                >
                  {pct}%
                </button>
              ))}
              {['left', 'center', 'right'].map((al) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => onEditBlock?.(chapterId, idx, { align: al })}
                  className={`px-1.5 py-0.5 rounded uppercase ${ (block.align || 'center') === al ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600' }`}
                >
                  {al[0]}
                </button>
              ))}
            </div>
          )}
        </div>
        {(block.caption || editMode) && (
          <figcaption
            contentEditable={editMode}
            suppressContentEditableWarning
            onBlur={(e) => editMode && onEditBlock?.(chapterId, idx, { caption: e.currentTarget.innerText.trim() })}
            className={editMode ? 'outline-none focus:bg-orange-50/50 rounded px-1' : ''}
            style={{ fontFamily: TYPO.bodyFont, fontSize: 10, color: '#475569', marginTop: 3, textAlign: 'center', fontWeight: 500 }}
          >
            {block.caption || 'Add figure caption…'}
          </figcaption>
        )}
      </figure>
    );
  }

  if (block.type === 'galleryRow') {
    const maxImgH = block.clampedMaxHeight || (block.items?.length >= 3 ? 175 : 225);
    const cols = block.items?.length >= 3 ? 3 : 2;
    return wrapWithEditGutter(
      <div style={{ paddingBottom: TYPO.figureGapBottom, display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 10 }}>
        {block.items.map((it, i) => (
          <figure key={it.figKey || i} style={{ margin: 0 }}>
            <div role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); onZoomFigure?.(it); }} className="group relative bg-white overflow-hidden cursor-zoom-in border border-slate-200 p-1.5">
              <img src={it.src} alt={it.alt || it.caption || 'Screenshot'} loading="lazy" draggable={false} style={{ width: '100%', maxHeight: maxImgH, objectFit: 'contain', display: 'block', margin: '0 auto', filter: 'contrast(1.06) saturate(1.06) brightness(1.01)' }} />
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
    return wrapWithEditGutter(
      <div style={{ paddingBottom: TYPO.tableGapBottom }}>
        <div className="border border-slate-300 overflow-hidden bg-white">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: TYPO.bodyFont, fontSize: '10.6px', lineHeight: 1.4 }}>
            <thead>
              <tr style={{ backgroundColor: '#1F2A44', color: '#ffffff' }}>
                {block.headers.map((h, hi) => (
                  <th
                    key={hi}
                    contentEditable={editMode}
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      if (!editMode) return;
                      const nextHeaders = [...block.headers];
                      nextHeaders[hi] = e.currentTarget.innerText.trim();
                      onEditBlock?.(chapterId, idx, { headers: nextHeaders });
                    }}
                    style={{ padding: '6px 9px', textAlign: 'left', fontWeight: 700 }}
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
                      contentEditable={editMode}
                      suppressContentEditableWarning
                      onBlur={(e) => {
                        if (!editMode) return;
                        const nextRows = block.rows.map((r, rIdx) =>
                          rIdx === ri ? r.map((c, cIdx) => (cIdx === ci ? e.currentTarget.innerText.trim() : c)) : r
                        );
                        onEditBlock?.(chapterId, idx, { rows: nextRows });
                      }}
                      style={{ padding: '5px 9px', color: '#1e293b', borderTop: '1px solid #e2e8f0' }}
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
