// Logical page geometry used for BOTH StPageFlip rendering and DOM height measurement.
// 660 x 650 (spread 1320 x 650, aspect ~2.03:1) ensures >=95% viewport width
// and >=92% available height simultaneously at 1920x1080, 1366x768, and 2560x1440.
import { extractPullQuote } from './snapshot';

export const PAGE_WIDTH = 660;
export const PAGE_HEIGHT = 650;

export const PAGE_PAD_X = 28;
export const PAGE_PAD_TOP = 14;
export const PAGE_PAD_BOTTOM = 12;
export const HEADER_GAP_BOTTOM = 10;
export const FOOTER_GAP_TOP = 8;

// Typography & layout tokens shared verbatim between hidden measurement host and live JSX render
export const TYPO = {
  bodyFont: "Inter, Arial, system-ui, -apple-system, sans-serif",
  headingFont: "Cambria, Georgia, 'Times New Roman', serif",
  bodySizePx: 12.6,
  bodyLineHeight: 1.58,
  subHeadingSizePx: 16,
  leadBoldSizePx: 14.4,
  headingSizePx: 16.5,
  subLabelSizePx: 10.5,
  paraGapBottom: 8,
  listGapBottom: 5,
  headingGapTopMidPage: 12,
  headingGapBottom: 7,
  subheadingGapTop: 8,
  subheadingGapBottom: 3,
  figureGapBottom: 10,
  // Tall figures allowed up to ~75% of page content height (~345px)
  figureMaxHeight: 345,
  tableGapBottom: 10,
  calloutGapBottom: 8,
  pullQuoteGapBottom: 10,
};

function widthPctForChoice(choice) {
  if (choice === 'medium' || choice === '60') return 60;
  if (choice === 'large' || choice === '80') return 80;
  return 100; // Default is ALWAYS Full width
}

/**
 * Detects short inline side headings at the start of a paragraph or list item
 * (e.g. "Objectives: ...", "Frontend: ...", "Step 1: ...").
 * Excludes URLs, email headers, phone labels, and long sentence clauses.
 */
function splitInlineLeadBold(raw) {
  const s = String(raw || '').trim();
  if (!s) return { leadBold: '', text: '' };

  // Strip explicit markdown bold prefix **Heading:** or **Heading**
  const mdMatch = s.match(/^\*\*([^*]{2,56})\*\*\s*(:)?\s*(.+)$/);
  if (mdMatch) {
    const label = mdMatch[1].trim() + (mdMatch[2] ? ':' : '');
    return { leadBold: label, text: mdMatch[3].trim() };
  }

  // Match short side-heading prefix ending with ':' or em/en-dash
  const colonMatch = s.match(/^([A-Za-z0-9][A-Za-z0-9\s,&/\-().]{1,42})(?::|\s+[–—-])\s+(.+)$/);
  if (colonMatch) {
    const lbl = colonMatch[1].trim();
    const wordCount = lbl.split(/\s+/).length;
    if (
      wordCount >= 1 &&
      wordCount <= 6 &&
      !/^(?:https?|ftp|mailto|www|t|e|tel|note)$/i.test(lbl) &&
      !/\.(?:com|org|in|edu|net|io)$/i.test(lbl)
    ) {
      const hasDash = /\s+[–—-]\s+/.test(s.slice(lbl.length, lbl.length + 5));
      return { leadBold: hasDash ? `${lbl} —` : `${lbl}:`, text: colonMatch[2].trim() };
    }
  }

  return { leadBold: '', text: s };
}

function isStandaloneSideHeading(line) {
  const s = String(line || '').trim();
  if (!s || s.length < 3 || s.length > 72) return false;
  if (/^https?:\/\/|@/.test(s)) return false;
  if (/^\*\*.+\*\*$/.test(s)) return true;
  // Numbered or multi-level numbered headings like "1. Registration and Login" or "2.1 Data Flow"
  if (/^\d+(?:\.\d+)*\.?\s+[A-Z][A-Za-z0-9\s,&/\-()]{2,56}$/.test(s) && !s.endsWith('.')) return true;
  // Short label ending in ':' on its own line (e.g. "Key Features:", "Problem Statement:")
  if (/^[A-Z][A-Za-z0-9\s,&/\-()]{2,56}:$/.test(s)) return true;
  // Short standalone Title-Case or ALL-CAPS heading without trailing punctuation (e.g. "System Requirements", "FUTURE SCOPE")
  const words = s.split(/\s+/);
  if (
    words.length >= 1 &&
    words.length <= 6 &&
    !/[.,;!?]$/.test(s) &&
    /^[A-Z]/.test(s) &&
    words.every((w) => /^[A-Z0-9(]/.test(w) || /^(?:and|or|of|for|in|to|the|with|via|by|a|an|on)$/i.test(w))
  ) {
    return true;
  }
  return false;
}

/**
 * Parse a section's multi-paragraph text into typed atomic/splittable content blocks.
 */
function parseTextIntoBlocks(rawText, sectionKey) {
  const raw = String(rawText || '').trim();
  if (!raw) return [];

  const blocks = [];
  const chunks = raw.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);

  for (const chunk of chunks) {
    if (chunk.startsWith('### ')) {
      blocks.push({
        type: 'subheading',
        sectionKey,
        text: chunk.replace(/^###\s+/, '').replace(/^\*\*|\*\*$/g, '').trim(),
      });
      continue;
    }

    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    const isBulletList = lines.length >= 1 && lines.every((l) => /^[-•*]\s+/.test(l));
    const isNumberedList = lines.length >= 1 && lines.every((l) => /^\d+[\.\)]\s+/.test(l));

    if (isBulletList) {
      for (const line of lines) {
        const cleaned = line.replace(/^[-•*]\s+/, '').trim();
        const { leadBold, text } = splitInlineLeadBold(cleaned);
        blocks.push({
          type: 'listItem',
          sectionKey,
          ordered: false,
          marker: '•',
          leadBold,
          text,
        });
      }
      continue;
    }

    if (isNumberedList) {
      for (const line of lines) {
        const match = line.match(/^(\d+[\.\)])\s+(.*)$/);
        if (match) {
          const rest = match[2].trim();
          // Standalone short numbered side heading like "1. Registration and Login"
          if (lines.length === 1 && isStandaloneSideHeading(line)) {
            blocks.push({
              type: 'subheading',
              sectionKey,
              text: line,
            });
          } else {
            const { leadBold, text } = splitInlineLeadBold(rest);
            blocks.push({
              type: 'listItem',
              sectionKey,
              ordered: true,
              marker: match[1],
              leadBold,
              text,
            });
          }
        }
      }
      continue;
    }

    // Single standalone side-heading line
    if (lines.length === 1 && isStandaloneSideHeading(lines[0])) {
      blocks.push({
        type: 'subheading',
        sectionKey,
        text: lines[0].replace(/^\*\*|\*\*$/g, '').trim(),
      });
      continue;
    }

    // Handle a side-heading on line 1 followed immediately by paragraph lines
    if (lines.length > 1 && isStandaloneSideHeading(lines[0])) {
      blocks.push({
        type: 'subheading',
        sectionKey,
        text: lines[0].replace(/^\*\*|\*\*$/g, '').trim(),
      });
      const { leadBold, text } = splitInlineLeadBold(lines.slice(1).join(' '));
      blocks.push({
        type: 'paragraph',
        sectionKey,
        leadBold,
        text,
      });
      continue;
    }

    const { leadBold, text } = splitInlineLeadBold(lines.join(' '));
    blocks.push({
      type: 'paragraph',
      sectionKey,
      leadBold,
      text,
    });
  }

  return blocks;
}

/**
 * Converts a project record into ONE continuous ordered stream of content blocks
 * matching the official Dr. RVR NRI Institute of Technology section sequence.
 * Assigns sequential figure numbers ("Figure 1: ...") and respects saved figureWidths.
 */
export function buildContentBlocks(project, imageMetrics = {}) {
  const blocks = [];
  const figWidths = project.figureWidths || {};
  let figureCounter = 0;

  const addSection = (key, num, title, subtitle, text, extraBefore = [], extraAfter = []) => {
    const parsed = parseTextIntoBlocks(text, key);
    const hasAnything =
      parsed.length > 0 || extraBefore.length > 0 || extraAfter.length > 0;

    if (!hasAnything && !project.isTemplateGuide) return;

    // Drop-cap on the first paragraph of Abstract and Introduction ONLY
    if ((key === 'abstract' || key === 'introduction') && parsed.length > 0) {
      const firstPara = parsed.find((b) => b.type === 'paragraph' && b.text.length >= 40);
      if (firstPara) firstPara.isDropCap = true;
    }

    blocks.push({
      type: 'heading',
      sectionKey: key,
      sectionNumber: num,
      title,
      subtitle,
    });

    blocks.push(...extraBefore);

    if (parsed.length > 0) {
      blocks.push(...parsed);
    } else if (project.isTemplateGuide) {
      blocks.push({
        type: 'paragraph',
        sectionKey: key,
        text: 'No content provided for this section yet.',
        isPlaceholder: true,
      });
    }

    // Subtle pull-quote on Abstract and Conclusion using a REAL sentence from the document
    if ((key === 'abstract' || key === 'conclusion') && !project.isTemplateGuide) {
      const q = extractPullQuote(text);
      if (q && String(text || '').trim().length > 260) {
        blocks.push({
          type: 'pullQuote',
          sectionKey: key,
          text: q,
        });
      }
    }

    blocks.push(...extraAfter);
  };

  // 1. Abstract
  addSection(
    'abstract',
    1,
    'ABSTRACT',
    'Section 1 · Executive Project Summary',
    project.abstract,
    [],
    project.isTemplateGuide
      ? [
          {
            type: 'callout',
            sectionKey: 'abstract',
            title: 'Template Note:',
            text: 'Keep the abstract as one crisp paragraph (~100–200 words) covering problem, approach, main results, and key outcome.',
          },
        ]
      : []
  );

  // 2. Introduction
  addSection(
    'introduction',
    2,
    'INTRODUCTION',
    'Section 2 · Background, Problem & Objectives',
    project.introduction
  );

  // 3. Block Diagram / Architecture
  const archBefore = [];
  if (project.architectureImage) {
    figureCounter++;
    const figKey = 'architecture';
    const meta = project.figureMeta?.[figKey];
    const needsFullPage = meta && meta.kind === 'diagram' && meta.estMinTextPx < 14;
    archBefore.push({
      type: 'figure',
      sectionKey: 'architecture',
      figKey,
      figNumber: figureCounter,
      widthPct: widthPctForChoice(figWidths[figKey]),
      src: project.architectureImage,
      alt: `${project.title} system block diagram and architecture`,
      caption: `Figure ${figureCounter}: System Block Diagram / Architecture`,
      maxHeight: needsFullPage ? 445 : TYPO.figureMaxHeight,
      fullPage: Boolean(needsFullPage),
    });
  } else if (project.isTemplateGuide) {
    archBefore.push({
      type: 'placeholderDiag',
      sectionKey: 'architecture',
    });
  }
  addSection(
    'architecture',
    3,
    'BLOCK DIAGRAM / ARCHITECTURE',
    'Section 3 · System Components & Workflow',
    project.architecture,
    archBefore
  );

  // 4. Algorithm or Proposed Model
  addSection(
    'algorithm',
    4,
    'ALGORITHM OR PROPOSED MODEL',
    'Section 4 · Working Steps, Input, Processing & Output',
    project.algorithm
  );

  // 5. Results & Comparison Table
  const resultsAfter = [];
  if (
    project.comparisonTable &&
    Array.isArray(project.comparisonTable.headers) &&
    project.comparisonTable.headers.length > 0 &&
    Array.isArray(project.comparisonTable.rows) &&
    project.comparisonTable.rows.length > 0
  ) {
    resultsAfter.push({
      type: 'table',
      sectionKey: 'results',
      headers: project.comparisonTable.headers,
      rows: project.comparisonTable.rows,
    });
  }
  addSection(
    'results',
    5,
    'RESULTS',
    'Section 5 · Observations, Metrics & Comparison',
    project.results,
    [],
    resultsAfter
  );

  // 6. Real-Time Applications
  addSection(
    'applications',
    6,
    'REAL-TIME APPLICATIONS',
    'Section 6 · Practical Use Cases & Real-World Value',
    project.applications
  );

  // 7. Conclusion
  addSection(
    'conclusion',
    7,
    'CONCLUSION',
    'Section 7 · Findings & Future Improvements',
    project.conclusion
  );

  // 8. Project Screenshots Gallery (2-column device-framed grid when >= 2 images, full-width for 1)
  if (Array.isArray(project.resultImages) && project.resultImages.length > 0) {
    blocks.push({
      type: 'heading',
      sectionKey: 'screenshots',
      sectionNumber: 8,
      title: 'PROJECT SCREENSHOTS',
      subtitle: 'Extracted Figures & Output Gallery',
    });

    const imgs = project.resultImages;
    if (imgs.length === 1) {
      figureCounter++;
      const figKey = 'result-0';
      blocks.push({
        type: 'figure',
        sectionKey: 'screenshots',
        figKey,
        figNumber: figureCounter,
        widthPct: widthPctForChoice(figWidths[figKey]),
        src: imgs[0],
        alt: `${project.title} screenshot ${figureCounter}`,
        caption: `Figure ${figureCounter}: Application Screenshot & Output`,
        maxHeight: TYPO.figureMaxHeight,
        deviceFrame: true,
      });
    } else {
      // Wide screenshots (>= 1.45 aspect ratio) get 1 large full-width row; portrait/square share 2-column grid
      let i = 0;
      while (i < imgs.length) {
        const m = imageMetrics[imgs[i]];
        const isWide = m && m.w / (m.h || 1) >= 1.45;
        if (isWide || i + 1 >= imgs.length) {
          figureCounter++;
          const figKey = `result-${i}`;
          blocks.push({
            type: 'figure',
            sectionKey: 'screenshots',
            figKey,
            figNumber: figureCounter,
            widthPct: widthPctForChoice(figWidths[figKey]),
            src: imgs[i],
            alt: `${project.title} output figure ${figureCounter}`,
            caption: `Figure ${figureCounter}: Output Screenshot`,
            maxHeight: 290,
            deviceFrame: true,
          });
          i += 1;
        } else {
          const pair = [];
          for (let j = i; j < Math.min(i + 2, imgs.length); j++) {
            figureCounter++;
            pair.push({
              figKey: `result-${j}`,
              figNumber: figureCounter,
              src: imgs[j],
              alt: `${project.title} output figure ${figureCounter}`,
              caption: `Figure ${figureCounter}: Output Screenshot`,
            });
          }
          blocks.push({
            type: 'galleryRow',
            sectionKey: 'screenshots',
            items: pair,
          });
          i += 2;
        }
      }
    }
  }

  // 9. References (only if present in source paper)
  if (String(project.references || '').trim()) {
    addSection(
      'references',
      Array.isArray(project.resultImages) && project.resultImages.length > 0 ? 9 : 8,
      'REFERENCES',
      'Citations from Source Paper',
      project.references
    );
  }

  return blocks;
}

/**
 * Loads natural image aspect ratios so figure block heights are measured accurately
 * on the first pagination pass with zero layout shift.
 */
export async function preloadBlockImageMetrics(blocks) {
  const map = {};
  const srcs = new Set();
  for (const b of blocks) {
    if (b.type === 'figure' && b.src) srcs.add(b.src);
    if (b.type === 'galleryRow') {
      b.items.forEach((it) => it.src && srcs.add(it.src));
    }
  }
  await Promise.all(
    Array.from(srcs).map(
      (src) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            map[src] = { w: img.naturalWidth || 16, h: img.naturalHeight || 10 };
            resolve();
          };
          img.onerror = () => {
            map[src] = { w: 16, h: 10 };
            resolve();
          };
          img.src = src;
        })
    )
  );
  return map;
}

function createMeasureNode(block, { isTopOfPage, contentWidth, maxHeight, imageMetrics }) {
  const wrap = document.createElement('div');
  wrap.style.boxSizing = 'border-box';
  wrap.style.width = `${contentWidth}px`;
  wrap.style.fontFamily = TYPO.bodyFont;

  if (block.type === 'chapterOpener') {
    wrap.style.paddingTop = isTopOfPage ? '0px' : '14px';
    wrap.style.paddingBottom = '18px'; // 10px pad + 2px border + 8px marginBottom (rounded cleanly)
    wrap.style.borderBottom = '2px solid #F26522';

    const chipRow = document.createElement('div');
    chipRow.style.display = 'flex';
    chipRow.style.flexWrap = 'wrap';
    chipRow.style.alignItems = 'center';
    chipRow.style.gap = '8px';
    chipRow.style.marginBottom = '6px';

    const chLbl = document.createElement('span');
    chLbl.textContent = `CHAPTER ${String(block.chapterNumber || 1).padStart(2, '0')}`;
    chLbl.style.fontSize = '11px';
    chLbl.style.fontWeight = '700';
    chLbl.style.letterSpacing = '0.18em';
    chipRow.appendChild(chLbl);

    if (block.department) {
      const dept = document.createElement('span');
      dept.textContent = block.department;
      dept.style.fontSize = '9px';
      dept.style.fontWeight = '700';
      dept.style.padding = '2px 8px';
      dept.style.borderRadius = '9999px';
      chipRow.appendChild(dept);
    }
    wrap.appendChild(chipRow);

    const h1 = document.createElement('div');
    h1.textContent = block.title || '';
    h1.style.fontFamily = TYPO.headingFont;
    h1.style.fontWeight = '700';
    h1.style.fontSize = '28px';
    h1.style.lineHeight = '1.12';
    wrap.appendChild(h1);

    if (block.author || block.guide) {
      const meta = document.createElement('div');
      meta.textContent = [block.author ? `By: ${block.author}` : '', block.guide ? `Guide: ${block.guide}` : ''].filter(Boolean).join('   ');
      meta.style.marginTop = '6px';
      meta.style.fontSize = '10.5px';
      meta.style.lineHeight = '1.35';
      wrap.appendChild(meta);
    }

    if (block.atAGlance) {
      const entries = ['problem', 'solution', 'technology', 'users'].filter((k) => Boolean(String(block.atAGlance[k] || '').trim()));
      if (entries.length > 0) {
        const g = document.createElement('div');
        g.style.marginTop = '8px';
        g.style.height = entries.length > 2 ? '68px' : '34px';
        wrap.appendChild(g);
      }
    }

    if (block.coverSrc) {
      const metric = imageMetrics?.[block.coverSrc] || { w: 16, h: 9 };
      const ratio = metric.h / (metric.w || 1);
      const innerW = Math.max(120, contentWidth - 14); // p-1.5 (6px*2) + 1px*2 border
      const maxCoverH = Math.min(200, Math.round((maxHeight || 500) * 0.4));
      const imgH = Math.min(maxCoverH, Math.max(90, Math.round(innerW * ratio)));
      const box = document.createElement('div');
      box.style.marginTop = '10px';
      box.style.height = `${imgH + 14}px`; // p-1.5 (12px) + 2px border
      wrap.appendChild(box);
    }

    return wrap;
  }

  if (block.type === 'heading') {
    wrap.style.paddingTop = isTopOfPage ? '0px' : `${TYPO.headingGapTopMidPage}px`;
    wrap.style.paddingBottom = `${TYPO.headingGapBottom}px`;
    wrap.style.textAlign = 'center';

    const row = document.createElement('div');
    row.style.display = 'inline-flex';
    row.style.alignItems = 'center';
    row.style.gap = '8px';

    if (block.sectionNumber) {
      const chip = document.createElement('span');
      chip.textContent = String(block.sectionNumber);
      chip.style.width = '22px';
      chip.style.height = '22px';
      chip.style.borderRadius = '9999px';
      chip.style.display = 'inline-flex';
      chip.style.alignItems = 'center';
      chip.style.justifyContent = 'center';
      chip.style.fontSize = '11px';
      chip.style.fontWeight = '700';
      row.appendChild(chip);
    }

    const h = document.createElement('div');
    h.textContent = block.title;
    h.style.fontFamily = TYPO.headingFont;
    h.style.fontWeight = '700';
    h.style.fontSize = `${TYPO.headingSizePx}px`;
    h.style.lineHeight = '1.22';
    h.style.letterSpacing = '0.03em';
    h.style.textTransform = 'uppercase';
    row.appendChild(h);
    wrap.appendChild(row);

    if (block.subtitle) {
      const sub = document.createElement('div');
      sub.textContent = block.subtitle;
      sub.style.fontSize = `${TYPO.subLabelSizePx}px`;
      sub.style.lineHeight = '1.35';
      sub.style.marginTop = '3px';
      wrap.appendChild(sub);
    }

    const rule = document.createElement('div');
    rule.style.width = '48px';
    rule.style.height = '2px';
    rule.style.margin = '5px auto 0';
    wrap.appendChild(rule);
    return wrap;
  }

  if (block.type === 'subheading') {
    wrap.style.paddingTop = isTopOfPage ? '0px' : `${TYPO.subheadingGapTop}px`;
    wrap.style.paddingBottom = `${TYPO.subheadingGapBottom}px`;
    const h = document.createElement('div');
    h.textContent = block.text;
    h.style.fontFamily = TYPO.headingFont;
    h.style.fontWeight = '700';
    h.style.fontSize = `${TYPO.subHeadingSizePx}px`;
    h.style.lineHeight = '1.32';
    h.style.paddingLeft = '8px';
    h.style.borderLeft = '2.5px solid #0E7C7B';
    wrap.appendChild(h);
    return wrap;
  }

  if (block.type === 'paragraph') {
    wrap.style.paddingBottom = `${TYPO.paraGapBottom}px`;
    const p = document.createElement('p');
    if (block.leadBold) {
      const strong = document.createElement('strong');
      strong.textContent = `${block.leadBold} `;
      strong.style.fontFamily = TYPO.headingFont;
      strong.style.fontWeight = '700';
      strong.style.fontStyle = 'normal';
      strong.style.fontSize = `${TYPO.leadBoldSizePx}px`;
      p.appendChild(strong);
      p.appendChild(document.createTextNode(block.text || ''));
    } else {
      p.textContent = block.text;
    }
    p.style.margin = '0';
    p.style.fontSize = `${TYPO.bodySizePx}px`;
    p.style.lineHeight = String(TYPO.bodyLineHeight);
    p.style.textAlign = block.isPlaceholder ? 'left' : 'justify';
    if (!block.isPlaceholder) {
      p.style.hyphens = 'auto';
      p.style.webkitHyphens = 'auto';
    }
    if (block.isDropCap && !block.isPlaceholder) {
      p.className = 'magazine-drop-cap';
      p.style.minHeight = '44px';
    }
    if (block.isPlaceholder) {
      p.style.padding = '10px 12px';
      p.style.border = '1px dashed #cbd5e1';
      p.style.borderRadius = '8px';
      p.style.textAlign = 'left';
    }
    wrap.appendChild(p);
    return wrap;
  }

  if (block.type === 'pullQuote') {
    wrap.style.paddingBottom = `${TYPO.pullQuoteGapBottom}px`;
    const q = document.createElement('div');
    q.style.padding = '9px 14px';
    q.style.borderLeft = '3px solid #0E7C7B';
    q.style.fontFamily = TYPO.headingFont;
    q.style.fontStyle = 'italic';
    q.style.fontSize = '13.5px';
    q.style.lineHeight = '1.45';
    q.textContent = `“${block.text}”`;
    wrap.appendChild(q);
    return wrap;
  }

  if (block.type === 'listItem') {
    wrap.style.paddingBottom = `${TYPO.listGapBottom}px`;
    wrap.style.display = 'flex';
    wrap.style.alignItems = 'flex-start';
    wrap.style.gap = '7px';
    wrap.style.paddingLeft = '4px';

    const marker = document.createElement('span');
    marker.textContent = block.isContinuation ? '' : block.marker;
    marker.style.minWidth = block.ordered ? '18px' : '10px';
    marker.style.fontSize = `${TYPO.bodySizePx}px`;
    marker.style.lineHeight = String(TYPO.bodyLineHeight);
    marker.style.flexShrink = '0';

    const txt = document.createElement('div');
    if (block.leadBold && !block.isContinuation) {
      const strong = document.createElement('strong');
      strong.textContent = `${block.leadBold} `;
      strong.style.fontFamily = TYPO.headingFont;
      strong.style.fontWeight = '700';
      strong.style.fontStyle = 'normal';
      strong.style.fontSize = `${TYPO.leadBoldSizePx}px`;
      txt.appendChild(strong);
      txt.appendChild(document.createTextNode(block.text || ''));
    } else {
      txt.textContent = block.text;
    }
    txt.style.flex = '1';
    txt.style.fontSize = `${TYPO.bodySizePx}px`;
    txt.style.lineHeight = String(TYPO.bodyLineHeight);
    txt.style.textAlign = 'justify';
    txt.style.hyphens = 'auto';
    txt.style.webkitHyphens = 'auto';

    wrap.appendChild(marker);
    wrap.appendChild(txt);
    return wrap;
  }

  if (block.type === 'callout') {
    wrap.style.paddingBottom = `${TYPO.calloutGapBottom}px`;
    const box = document.createElement('div');
    box.style.padding = '8px 11px';
    box.style.border = '1px solid #fcd34d';
    box.style.borderRadius = '8px';
    box.style.fontSize = '11px';
    box.style.lineHeight = '1.45';
    box.textContent = `${block.title || ''} ${block.text}`;
    wrap.appendChild(box);
    return wrap;
  }

  if (block.type === 'divider') {
    const box = document.createElement('div');
    box.style.height = '18px';
    wrap.appendChild(box);
    return wrap;
  }

  if (block.type === 'pageBreak') {
    const box = document.createElement('div');
    box.style.height = '16px';
    wrap.appendChild(box);
    return wrap;
  }

  if (block.type === 'placeholderDiag') {
    wrap.style.paddingBottom = `${TYPO.figureGapBottom}px`;
    const box = document.createElement('div');
    box.style.height = '110px';
    box.style.border = '1px dashed #94a3b8';
    box.style.borderRadius = '8px';
    wrap.appendChild(box);
    return wrap;
  }

  if (block.type === 'figure') {
    wrap.style.paddingBottom = `${TYPO.figureGapBottom}px`;
    const wPct = (block.widthPct || 100) / 100;
    const frameW = Math.round(contentWidth * wPct);
    const innerW = Math.max(80, frameW - 14); // 6px padding * 2 + 2px border
    const metric = imageMetrics?.[block.src] || { w: 16, h: 10 };
    const ratio = metric.h / (metric.w || 1);
    const capH = Math.round((maxHeight || 520) * 0.84);
    const maxH = Math.min(block.clampedMaxHeight || block.maxHeight || TYPO.figureMaxHeight, capH);
    const imgH = Math.min(maxH, Math.max(80, Math.round(innerW * ratio)));
    const chromeH = block.deviceFrame ? 20 : 0;
    const captionH = block.caption ? 19 : 0;

    const total = imgH + chromeH + 14 + captionH;
    const box = document.createElement('div');
    box.style.height = `${total}px`;
    wrap.appendChild(box);
    return wrap;
  }

  if (block.type === 'galleryRow') {
    wrap.style.paddingBottom = `${TYPO.figureGapBottom}px`;
    const cols = block.items?.length >= 3 ? 3 : 2;
    const cellW = Math.max(70, Math.floor((contentWidth - 10 * (cols - 1)) / cols) - 14);
    let maxImgH = 110;
    for (const it of block.items || []) {
      const m = imageMetrics?.[it.src] || { w: 4, h: 3 };
      const r = m.h / (m.w || 1);
      maxImgH = Math.max(maxImgH, Math.round(cellW * r));
    }
    const maxRowImgH = block.clampedMaxHeight || (cols === 3 ? 175 : 225);
    const imgH = Math.min(maxRowImgH, maxImgH);
    const box = document.createElement('div');
    box.style.height = `${imgH + 14 + 18}px`; // p-1.5 + border + caption
    wrap.appendChild(box);
    return wrap;
  }

  if (block.type === 'table') {
    wrap.style.paddingBottom = `${TYPO.tableGapBottom}px`;
    const frame = document.createElement('div');
    frame.style.border = '1px solid #cbd5e1';
    frame.style.borderRadius = '6px';
    frame.style.overflow = 'hidden';

    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '10.8px';
    table.style.lineHeight = '1.4';

    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of block.headers) {
      const th = document.createElement('th');
      th.textContent = h;
      th.style.padding = '6px 9px';
      th.style.textAlign = 'left';
      th.style.fontWeight = '700';
      th.style.borderBottom = '1px solid #cbd5e1';
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const row of block.rows) {
      const tr = document.createElement('tr');
      for (const cell of row) {
        const td = document.createElement('td');
        td.textContent = cell;
        td.style.padding = '5px 9px';
        td.style.borderBottom = '1px solid #e2e8f0';
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    frame.appendChild(table);
    wrap.appendChild(frame);
    return wrap;
  }

  return wrap;
}

function splitTextBlockToFit(block, remainingHeight, isTopOfPage, ctx) {
  const words = String(block.text || '').split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { fit: null, rest: block };

  let lo = 1;
  let hi = words.length - 1;
  let best = 0;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = { ...block, text: words.slice(0, mid).join(' ') };
    const h = ctx.measure(candidate, isTopOfPage);
    if (h <= remainingHeight) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best === 0) return { fit: null, rest: block };

  return {
    fit: { ...block, text: words.slice(0, best).join(' ') },
    rest: {
      ...block,
      leadBold: '',
      text: words.slice(best).join(' '),
      isDropCap: false,
      isContinuation: block.type === 'listItem' ? true : block.isContinuation,
    },
  };
}

/**
 * Continuous-flow DOM paginator.
 * Default startPageNumber = 5:
 *   Page 1: Poster Cover (left)
 *   Page 2: Title Page (right)
 *   Page 3: Contents of Presentation (left)
 *   Page 4: At a Glance / Executive Snapshot (right)
 *   Pages 5..N-1: Continuous content stream
 *   Page N: Thank You
 */
export function paginateBlocks(blocks, { contentWidth, maxHeight, imageMetrics = {}, startPageNumber = 5 }) {
  if (!blocks || !blocks.length) {
    return { pages: [], sectionPages: {}, metrics: [] };
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0px';
  host.style.width = `${contentWidth}px`;
  host.style.visibility = 'hidden';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  document.body.appendChild(host);

  const measure = (block, isTopOfPage) => {
    host.innerHTML = '';
    const node = createMeasureNode(block, { isTopOfPage, contentWidth, maxHeight, imageMetrics });
    host.appendChild(node);
    return Math.ceil(node.getBoundingClientRect().height);
  };

  const ctx = { measure };
  const TWO_LINES_MIN_PX = Math.ceil(TYPO.bodySizePx * TYPO.bodyLineHeight * 2) + 2;

  const pages = [];
  const sectionPages = {};
  const queue = [...blocks];
  const deferred = [];

  let currentItems = [];
  let currentHeight = 0;

  const FIGURE_FIT_MIN_REMAINING = Math.max(185, Math.round(maxHeight * 0.36));

  const tryFitAtomicIntoRemaining = (block, remainingPx) => {
    if (block.type === 'figure') {
      const overhead = (block.deviceFrame ? 22 : 0) + (block.caption ? 22 : 0) + 14 + TYPO.figureGapBottom;
      const availImgH = Math.floor(remainingPx - overhead);
      if (availImgH >= 150) {
        return { ...block, clampedMaxHeight: availImgH };
      }
      return null;
    }
    if (block.type === 'galleryRow') {
      const overhead = 14 + 20 + TYPO.figureGapBottom;
      const availImgH = Math.floor(remainingPx - overhead);
      if (availImgH >= 135) {
        return { ...block, clampedMaxHeight: availImgH };
      }
      return null;
    }
    return null;
  };

  const commitPage = () => {
    if (currentItems.length === 0) return;

    // Never leave a large empty gap when a deferred figure/gallery can fit brightly & clearly right below!
    if (deferred.length > 0) {
      const remaining = maxHeight - currentHeight;
      if (remaining >= FIGURE_FIT_MIN_REMAINING) {
        const fitted = tryFitAtomicIntoRemaining(deferred[0], remaining);
        if (fitted) {
          deferred.shift();
          const fh = measure(fitted, false);
          currentItems.push({ ...fitted, isTopOfPage: false });
          currentHeight += Math.min(fh, remaining);
        }
      }
    }

    const usedPx = Math.min(maxHeight, Math.round(currentHeight));
    const usedHeightPct = maxHeight > 0 ? Math.round((usedPx / maxHeight) * 1000) / 10 : 0;
    pages.push({
      items: currentItems,
      usedPx,
      maxHeight,
      usedHeightPct,
      unusedHeightPct: Math.max(0, Math.round((100 - usedHeightPct) * 10) / 10),
    });
    currentItems = [];
    currentHeight = 0;
  };

  const flushDeferredAtTopOfNewPage = () => {
    let safety = 0;
    while (deferred.length > 0 && safety < 20) {
      safety++;
      const d = deferred[0];
      const isTop = currentItems.length === 0;
      const dh = measure(d, isTop);
      if (isTop || currentHeight + dh <= maxHeight) {
        deferred.shift();
        const placed = { ...d, isTopOfPage: isTop };
        if (isTop && dh > maxHeight && (d.type === 'figure' || d.type === 'galleryRow')) {
          placed.clampedMaxHeight = Math.max(150, maxHeight - 46);
        }
        currentItems.push(placed);
        currentHeight += Math.min(dh, maxHeight);
      } else {
        const remaining = maxHeight - currentHeight;
        if (remaining >= FIGURE_FIT_MIN_REMAINING) {
          const fitted = tryFitAtomicIntoRemaining(d, remaining);
          if (fitted) {
            deferred.shift();
            const fh = measure(fitted, false);
            currentItems.push({ ...fitted, isTopOfPage: false });
            currentHeight += Math.min(fh, remaining);
            continue;
          }
        }
        break;
      }
    }
  };

  const startNextPage = () => {
    commitPage();
    flushDeferredAtTopOfNewPage();
  };

  let guard = 0;
  while ((queue.length > 0 || deferred.length > 0) && guard < 5000) {
    guard++;

    if (currentItems.length === 0 && deferred.length > 0) {
      flushDeferredAtTopOfNewPage();
      if (queue.length === 0 && deferred.length === 0) break;
      if (currentHeight >= maxHeight - 16 && (queue.length > 0 || deferred.length > 0)) {
        commitPage();
        continue;
      }
    }

    if (queue.length === 0) {
      commitPage();
      continue;
    }

    const block = queue.shift();

    if (block.type === 'pageBreak') {
      if (currentItems.length > 0) {
        currentItems.push({ ...block, isTopOfPage: false });
        startNextPage();
      } else {
        currentItems.push({ ...block, isTopOfPage: true });
      }
      continue;
    }

    const isTop = currentItems.length === 0;
    const h = measure(block, isTop);
    const remaining = maxHeight - currentHeight;

    // Atomic figures, gallery rows, tables, placeholder diagrams, chapter openers
    if (
      block.type === 'chapterOpener' ||
      block.type === 'figure' ||
      block.type === 'galleryRow' ||
      block.type === 'table' ||
      block.type === 'placeholderDiag'
    ) {
      if (h <= remaining) {
        currentItems.push({ ...block, isTopOfPage: isTop });
        currentHeight += h;
      } else if (isTop) {
        const placed = { ...block, isTopOfPage: true };
        if (block.type === 'figure' || block.type === 'galleryRow') {
          placed.clampedMaxHeight = Math.max(150, maxHeight - 46);
        }
        currentItems.push(placed);
        currentHeight = maxHeight;
        commitPage();
      } else if ((block.type === 'figure' || block.type === 'galleryRow') && remaining >= FIGURE_FIT_MIN_REMAINING) {
        // Fit the image brightly & clearly right below the previous topic instead of leaving a big blank page!
        const fitted = tryFitAtomicIntoRemaining(block, remaining);
        if (fitted) {
          const fh = measure(fitted, false);
          currentItems.push({ ...fitted, isTopOfPage: false });
          currentHeight += Math.min(fh, remaining);
        } else {
          deferred.push(block);
        }
      } else {
        // Pull following text up to fill remaining small gap; defer atomic block to top of next page
        deferred.push(block);
      }
      continue;
    }

    // Orphan control for headings & subheadings
    if (block.type === 'heading' || block.type === 'subheading') {
      const nextBlock = queue[0];
      let minFollow = TWO_LINES_MIN_PX;

      if (nextBlock) {
        if (
          nextBlock.type === 'chapterOpener' ||
          nextBlock.type === 'figure' ||
          nextBlock.type === 'galleryRow' ||
          nextBlock.type === 'table' ||
          nextBlock.type === 'placeholderDiag'
        ) {
          const nextH = measure(nextBlock, false);
          if (currentHeight + h + nextH <= maxHeight) {
            minFollow = nextH;
          } else if (
            (nextBlock.type === 'figure' || nextBlock.type === 'galleryRow') &&
            remaining - h >= FIGURE_FIT_MIN_REMAINING
          ) {
            // Plenty of space left below the heading — fit heading + diagram right here with zero waste!
            minFollow = FIGURE_FIT_MIN_REMAINING;
          } else {
            const textAfter = queue.find((b) => b.type === 'paragraph' || b.type === 'listItem');
            minFollow = textAfter ? TWO_LINES_MIN_PX : Math.min(nextH, maxHeight - h);
          }
        } else if (nextBlock.type === 'paragraph' || nextBlock.type === 'listItem') {
          const nextH = measure(nextBlock, false);
          minFollow = Math.min(TWO_LINES_MIN_PX, nextH);
        } else if (nextBlock.type === 'subheading') {
          const subH = measure(nextBlock, false);
          minFollow = subH + TWO_LINES_MIN_PX;
        }
      } else {
        minFollow = 0;
      }

      if (!isTop && currentHeight + h + minFollow > maxHeight) {
        queue.unshift(block);
        startNextPage();
        continue;
      }

      if (block.type === 'heading' && block.sectionKey && !sectionPages[block.sectionKey]) {
        sectionPages[block.sectionKey] = startPageNumber + pages.length;
      }

      currentItems.push({ ...block, isTopOfPage: isTop });
      currentHeight += h;
      continue;
    }

    // Callouts & Pull Quotes
    if (block.type === 'callout' || block.type === 'pullQuote') {
      if (h <= remaining || isTop) {
        currentItems.push({ ...block, isTopOfPage: isTop });
        currentHeight += Math.min(h, maxHeight);
      } else {
        queue.unshift(block);
        startNextPage();
      }
      continue;
    }

    // Paragraphs & List Items: fit OR word/line split
    if (h <= remaining) {
      currentItems.push({ ...block, isTopOfPage: isTop });
      currentHeight += h;
      continue;
    }

    if (remaining >= 22) {
      const { fit, rest } = splitTextBlockToFit(block, remaining, isTop, ctx);
      if (fit) {
        const fitH = measure(fit, isTop);
        currentItems.push({ ...fit, isTopOfPage: isTop });
        currentHeight += fitH;
        queue.unshift(rest);
        startNextPage();
        continue;
      }
    }

    if (!isTop) {
      queue.unshift(block);
      startNextPage();
      continue;
    }

    currentItems.push({ ...block, isTopOfPage: true });
    currentHeight = maxHeight;
    startNextPage();
  }

  commitPage();
  document.body.removeChild(host);

  // Track page fill metrics so verification can confirm every page except the last has <12% unused space
  const metrics = pages.map((pg, idx) => ({
    page: startPageNumber + idx,
    usedHeightPct: pg.usedHeightPct,
    unusedHeightPct: pg.unusedHeightPct,
  }));

  return { pages, sectionPages, metrics };
}
