import React from 'react';
import { getDepartmentColor } from '../data/magazines';

const HEADING_FONT = "Cambria, Georgia, 'Times New Roman', serif";
const BODY_FONT = 'Arial, Helvetica, sans-serif';

function VectorArrow({ direction = 'down', color = '#F26522', size = 34 }) {
  const rot = {
    down: 0,
    left: 90,
    up: 180,
    right: 270,
  }[direction] ?? 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-label={`Arrow ${direction}`}
      style={{ transform: `rotate(${rot}deg)` }}
      className="mx-auto block shrink-0"
    >
      <path
        d="M18 4V29M18 29L9 20M18 29L27 20"
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PublicBlockRenderer({
  block,
  accent = '#F26522',
  onZoomFigure,
  protectImages = false,
  sciencePrint = false,
  scienceFontSize = 10.5,
  showDropCaps = true,
}) {
  if (!block) return null;

  const deptAccent = block.department ? getDepartmentColor(block.department) : accent;
  const imgProps = {
    draggable: false,
    onContextMenu: protectImages ? (e) => e.preventDefault() : undefined,
  };

  if (block.type === 'chapterOpener') {
    const deptColor = getDepartmentColor(block.department);
    const numStr = String(block.chapterNumber || 1).padStart(2, '0');

    if (sciencePrint) {
      const kickerText =
        block.kicker || `${String(block.department || 'RESEARCH').toUpperCase()} · RESEARCH ARTICLE`;
      return (
        <div
          className="mb-3 pb-2.5 border-b border-slate-200"
          style={{ columnSpan: 'all' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span
              className="text-[9.5px] font-bold uppercase tracking-[0.2em]"
              style={{ color: deptColor, fontFamily: BODY_FONT }}
            >
              {kickerText}
            </span>
            <span
              className="text-[11px] font-bold uppercase tracking-wider text-slate-400 tabular-nums"
              style={{ fontFamily: BODY_FONT }}
            >
              Article {numStr}
            </span>
          </div>
          <h2
            className="font-bold leading-[1.12] text-[#1F2A44]"
            style={{ fontFamily: HEADING_FONT, fontSize: 28 }}
          >
            {block.title}
          </h2>
          {block.summary && (
            <p
              className="mt-1.5 text-[11.5px] italic text-slate-600 leading-snug"
              style={{ fontFamily: HEADING_FONT }}
            >
              {block.summary}
            </p>
          )}
          {(block.author || block.rollNo) && (
            <div
              className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-slate-600"
              style={{ fontFamily: BODY_FONT }}
            >
              {block.author}
              {block.rollNo ? ` (${block.rollNo})` : ''}
              {block.department ? ` · ${block.department}` : ''}
              {' · Dr. RVR NRI Institute of Technology'}
            </div>
          )}

          {block.atAGlance && (
            (() => {
              const items = [
                ['problem', 'PROBLEM'],
                ['solution', 'SOLUTION'],
                ['technology', 'TECHNOLOGY'],
                ['users', 'USERS'],
              ].filter(([k]) => Boolean(String(block.atAGlance[k] || '').trim()));
              if (!items.length) return null;
              return (
                <div
                  className="mt-2.5 bg-[#F3F4F6] px-3 py-2"
                  style={{ borderTop: `2.5px solid ${deptColor}` }}
                >
                  <div
                    className="text-[8.5px] font-bold uppercase tracking-[0.2em] mb-1"
                    style={{ color: deptColor, fontFamily: BODY_FONT }}
                  >
                    AT A GLANCE
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[9px] leading-snug" style={{ fontFamily: BODY_FONT }}>
                    {items.map(([k, lbl]) => (
                      <div key={k}>
                        <strong className="uppercase tracking-wider text-[#1F2A44] mr-1">{lbl}:</strong>
                        <span className="text-slate-700">{block.atAGlance[k]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()
          )}

          {block.coverSrc && (
            <div className="mt-2.5 rounded overflow-hidden border border-slate-200 bg-white p-1.5">
              <img
                src={block.coverSrc}
                alt={`${block.title} lead banner`}
                className="w-full max-h-[225px] object-contain mx-auto block cursor-zoom-in"
                onClick={() => onZoomFigure?.({ src: block.coverSrc, caption: block.title })}
                {...imgProps}
              />
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="mb-3 pb-2.5 border-b border-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="font-bold leading-none tabular-nums"
                style={{ fontFamily: HEADING_FONT, fontSize: 32, color: accent }}
              >
                {numStr}
              </span>
              {block.department && (
                <span
                  className="inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: deptColor }}
                >
                  {block.department}
                </span>
              )}
            </div>
            <h2
              className="font-bold leading-tight text-slate-900"
              style={{ fontFamily: HEADING_FONT, fontSize: 22 }}
            >
              {block.title}
            </h2>
            {(block.author || block.rollNo) && (
              <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-slate-600" style={{ fontFamily: BODY_FONT }}>
                {block.authorPhoto && (
                  <img
                    src={block.authorPhoto}
                    alt={block.author || 'Author'}
                    className="w-6 h-6 rounded-full object-cover border border-slate-300"
                    {...imgProps}
                  />
                )}
                <span>
                  <strong className="text-slate-800">By:</strong> {block.author}
                  {block.rollNo ? ` (${block.rollNo})` : ''}
                </span>
              </div>
            )}
          </div>
        </div>
        {block.coverSrc && (
          <div className="mt-3 rounded-xl overflow-hidden border border-slate-200 bg-white p-2 shadow-xs">
            <img
              src={block.coverSrc}
              alt={`${block.title} poster`}
              className="w-full max-h-[340px] object-contain mx-auto block cursor-zoom-in rounded-lg"
              onClick={() => onZoomFigure?.({ src: block.coverSrc, caption: block.title })}
              {...imgProps}
            />
          </div>
        )}
        {block.atAGlance && (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {[
              ['problem', 'Problem', '#F26522'],
              ['solution', 'Solution', '#0E7C7B'],
              ['technology', 'Technology', '#1F2A44'],
              ['users', 'Users', '#4338ca'],
            ]
              .filter(([k]) => Boolean(String(block.atAGlance[k] || '').trim()))
              .map(([k, lbl, col]) => (
                <div key={k} className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[8.8px] leading-snug">
                  <span className="font-bold uppercase tracking-wider mr-1" style={{ color: col }}>
                    {lbl}:
                  </span>
                  <span className="text-slate-700">{block.atAGlance[k]}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    );
  }

  if (block.type === 'heading') {
    if (sciencePrint) {
      return (
        <div className="mt-3 mb-1.5 break-after-avoid flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-[7px] h-[7px] shrink-0 inline-block"
            style={{ backgroundColor: deptAccent }}
          />
          <h3
            className="font-bold uppercase tracking-wide leading-tight"
            style={{ fontFamily: BODY_FONT, fontSize: 13.5, color: '#1F2A44' }}
          >
            {block.title}
          </h3>
        </div>
      );
    }
    return (
      <div className="mt-3.5 mb-2">
        <h3
          className="font-bold uppercase tracking-wide leading-tight"
          style={{ fontFamily: HEADING_FONT, fontSize: 16.5, color: '#1F2A44' }}
        >
          {block.title}
        </h3>
        {block.subtitle && (
          <div className="text-[9.5px] font-semibold mt-0.5" style={{ color: '#0E7C7B', fontFamily: BODY_FONT }}>
            {block.subtitle}
          </div>
        )}
        <div className="mt-1 h-[2.5px] w-11 rounded-full" style={{ backgroundColor: accent }} />
      </div>
    );
  }

  if (block.type === 'subheading') {
    return (
      <div
        className="mt-2.5 mb-1.5 pl-2 font-bold"
        style={{
          fontFamily: HEADING_FONT,
          fontStyle: sciencePrint ? 'italic' : 'normal',
          fontSize: sciencePrint ? 12 : 13.5,
          color: '#1F2A44',
          borderLeft: sciencePrint ? undefined : '2.5px solid #0E7C7B',
          paddingLeft: sciencePrint ? 0 : 8,
        }}
      >
        {block.text}
      </div>
    );
  }

  if (block.type === 'label') {
    return (
      <div
        className="my-1.5 font-bold uppercase tracking-[0.14em]"
        style={{
          fontFamily: BODY_FONT,
          fontSize: 11,
          color: '#1F2A44',
          textAlign: block.align === 'left' ? 'left' : block.align === 'right' ? 'right' : 'center',
        }}
      >
        {block.text}
      </div>
    );
  }

  if (block.type === 'arrow') {
    return (
      <div className="my-1.5 flex justify-center">
        <VectorArrow direction={block.direction || 'down'} color={accent} size={34} />
      </div>
    );
  }

  if (block.type === 'flowFigure') {
    const isHorizontal = block.layout === 'horizontal';
    const spanAll = sciencePrint && block.size !== 'column';
    return (
      <figure
        className="my-2.5 p-2.5 rounded border border-slate-200 bg-white shadow-xs break-inside-avoid"
        style={spanAll ? { columnSpan: 'all' } : undefined}
      >
        <div
          className={
            isHorizontal
              ? 'flex items-center justify-center gap-2 flex-wrap'
              : 'flex flex-col items-center gap-1.5'
          }
        >
          {(block.steps || []).map((step, idx) => {
            if (step.type === 'label') {
              return (
                <div
                  key={step.id || idx}
                  className="font-bold uppercase tracking-[0.14em] text-center"
                  style={{ fontSize: 10.5, color: '#1F2A44', fontFamily: BODY_FONT }}
                >
                  {step.text}
                </div>
              );
            }
            if (step.type === 'arrow') {
              return (
                <VectorArrow
                  key={step.id || idx}
                  direction={isHorizontal ? 'right' : step.direction || 'down'}
                  color={accent}
                  size={isHorizontal ? 26 : 32}
                />
              );
            }
            if (step.type === 'figure') {
              return (
                <img
                  key={step.id || idx}
                  src={step.src}
                  alt={step.caption || block.caption || 'Diagram'}
                  className="block mx-auto cursor-zoom-in rounded border border-slate-100 bg-white object-contain"
                  style={{
                    width: isHorizontal ? '42%' : '100%',
                    maxHeight: isHorizontal ? 220 : 240,
                  }}
                  onClick={() => onZoomFigure?.({ src: step.src, caption: step.caption || block.caption })}
                  {...imgProps}
                />
              );
            }
            return null;
          })}
        </div>
        {block.caption && (
          <figcaption
            className="mt-2 text-center italic text-[10px] text-slate-600"
            style={{ fontFamily: BODY_FONT }}
          >
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (block.type === 'figure') {
    const wPct = Number(block.widthPct || 100);
    const spanAll = sciencePrint && block.size !== 'column';
    return (
      <figure
        className={`my-2.5 p-2 rounded border border-slate-200 bg-white shadow-xs break-inside-avoid ${
          sciencePrint && block.size === 'plate' ? '-mx-3' : ''
        }`}
        style={spanAll ? { columnSpan: 'all' } : undefined}
      >
        <img
          src={block.src}
          alt={block.caption || 'Figure'}
          className="block mx-auto cursor-zoom-in object-contain bg-white"
          style={{
            width: `${wPct}%`,
            maxHeight: sciencePrint && block.size === 'column' ? 210 : 400,
          }}
          onClick={() => onZoomFigure?.({ src: block.src, caption: block.caption })}
          {...imgProps}
        />
        {block.caption && (
          <figcaption
            className={`mt-1.5 ${
              sciencePrint
                ? 'pt-1 border-t border-slate-200 text-left text-[9.5px] text-slate-600'
                : 'text-center text-[10px] italic text-slate-600'
            }`}
            style={{ fontFamily: BODY_FONT }}
          >
            {sciencePrint && (
              <strong className="mr-1" style={{ color: deptAccent }}>
                Fig. {block.figNum || 1}.
              </strong>
            )}
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (block.type === 'sidebarBox') {
    const bullets = Array.isArray(block.bullets) ? block.bullets : [];
    if (!bullets.length && !block.title) return null;
    return (
      <aside
        className="my-2.5 p-2.5 bg-[#F3F4F6] border-t-2 break-inside-avoid"
        style={{ borderTopColor: deptAccent, fontFamily: BODY_FONT }}
      >
        <div className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#1F2A44] mb-1">
          {block.title || 'In brief'}
        </div>
        <ul className="space-y-1 text-[9.5px] leading-snug text-slate-700">
          {bullets.map((b, bi) => (
            <li key={bi} className="flex items-start gap-1.5">
              <span className="w-1.5 h-1.5 mt-1 shrink-0 inline-block" style={{ backgroundColor: deptAccent }} />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </aside>
    );
  }

  if (block.type === 'pullQuote') {
    if (sciencePrint) {
      return (
        <blockquote
          className="my-3 py-2 px-4 border-y border-slate-300 text-center"
          style={{
            columnSpan: 'all',
            fontFamily: HEADING_FONT,
            fontStyle: 'italic',
            fontSize: 14,
            color: '#1F2A44',
          }}
        >
          <span className="font-bold text-lg leading-none mr-1" style={{ color: deptAccent }}>
            &ldquo;
          </span>
          {block.text}
          <span className="font-bold text-lg leading-none ml-1" style={{ color: deptAccent }}>
            &rdquo;
          </span>
        </blockquote>
      );
    }
    return (
      <blockquote
        className="my-2.5 px-3.5 py-2 rounded-r-md bg-orange-50/40 relative"
        style={{
          borderLeft: `3px solid ${accent}`,
          fontFamily: HEADING_FONT,
          fontStyle: 'italic',
          fontSize: 12,
          color: '#1F2A44',
        }}
      >
        <span className="font-bold text-lg leading-none mr-1" style={{ color: accent }}>
          &ldquo;
        </span>
        {block.text}
        <span className="font-bold text-lg leading-none ml-1" style={{ color: accent }}>
          &rdquo;
        </span>
      </blockquote>
    );
  }

  if (block.type === 'listItem') {
    return (
      <div
        className="flex items-start gap-2 mb-1.5 leading-[1.48] text-slate-800"
        style={{
          fontFamily: sciencePrint ? HEADING_FONT : BODY_FONT,
          fontSize: sciencePrint ? `${scienceFontSize}px` : '11.2px',
          paddingLeft: `${(block.level || 0) * 14}px`,
        }}
      >
        <span className="font-bold shrink-0 mt-[1px]" style={{ color: sciencePrint ? deptAccent : accent }}>
          {block.ordered ? block.marker || '1.' : sciencePrint ? '▪' : '•'}
        </span>
        {block.html ? (
          <span dangerouslySetInnerHTML={{ __html: block.html }} />
        ) : (
          <span>{block.text}</span>
        )}
      </div>
    );
  }

  if (block.type === 'table') {
    const richRows = Array.isArray(block.richRows) && block.richRows.length > 0 ? block.richRows : null;
    if (richRows) {
      return (
        <div className="my-2.5 overflow-x-auto break-inside-avoid">
          <table className="w-full border-collapse text-[10px] border border-slate-300" style={{ fontFamily: BODY_FONT }}>
            <tbody>
              {richRows.map((row, ri) => (
                <tr key={ri} className={ri === 0 ? 'bg-slate-800 text-white font-bold' : ri % 2 === 0 ? 'bg-slate-50' : 'bg-white'}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      colSpan={cell.colSpan || 1}
                      className="border border-slate-300 px-2 py-1.5 align-top"
                    >
                      {cell.text && <div className="whitespace-pre-line">{cell.text}</div>}
                      {(cell.images || []).map((imgSrc, ii) => (
                        <img
                          key={ii}
                          src={imgSrc}
                          alt="Cell diagram"
                          className="mt-1 max-w-full max-h-[120px] object-contain mx-auto block cursor-zoom-in"
                          onClick={() => onZoomFigure?.({ src: imgSrc, caption: cell.text || 'Table Image' })}
                          {...imgProps}
                        />
                      ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    const headers = block.headers || [];
    const rows = block.rows || [];
    return (
      <div className="my-2.5 overflow-x-auto break-inside-avoid">
        <table className="w-full border-collapse text-[10px] border border-slate-300" style={{ fontFamily: BODY_FONT }}>
          {headers.length > 0 && (
            <thead>
              <tr className="bg-slate-800 text-white">
                {headers.map((h, i) => (
                  <th key={i} className="border border-slate-300 px-2 py-1.5 text-left font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                {row.map((cell, ci) => (
                  <td key={ci} className="border border-slate-300 px-2 py-1.5 text-slate-800">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (block.type === 'divider') {
    return <hr className="my-3 border-slate-200" />;
  }

  if (block.type === 'paragraph') {
    return (
      <p
        className={`mb-2 text-slate-800 ${sciencePrint && block.isDropCap && showDropCaps ? 'magazine-drop-cap' : ''}`}
        style={{
          fontFamily: sciencePrint ? HEADING_FONT : BODY_FONT,
          fontSize: sciencePrint ? `${scienceFontSize}px` : '11.2px',
          lineHeight: sciencePrint ? 1.45 : 1.56,
          hyphens: sciencePrint ? 'auto' : undefined,
          textAlign: block.align === 'center' ? 'center' : block.align === 'right' ? 'right' : 'justify',
        }}
      >
        {block.html ? (
          <span dangerouslySetInnerHTML={{ __html: block.html }} />
        ) : (
          block.text
        )}
      </p>
    );
  }

  return null;
}
