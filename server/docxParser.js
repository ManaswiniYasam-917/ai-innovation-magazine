import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { db } from './db.js';

const UPLOAD_MEDIA_DIR = path.resolve(process.env.UPLOAD_DIR || './server/uploads', 'media');
fs.mkdirSync(UPLOAD_MEDIA_DIR, { recursive: true });

const ARROW_MAP = {
  '↓': 'down',
  '⬇': 'down',
  '⇓': 'down',
  '⇩': 'down',
  '→': 'right',
  '➡': 'right',
  '⇒': 'right',
  '➔': 'right',
  '➜': 'right',
  '➝': 'right',
  '➞': 'right',
  '-->': 'right',
  '->': 'right',
  '↑': 'up',
  '⬆': 'up',
  '⇑': 'up',
  '←': 'left',
  '⬅': 'left',
  '⇐': 'left',
  '<--': 'left',
  '<-': 'left',
  '↔': 'right',
  '↕': 'down',
};

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.emf': 'image/emf',
  '.wmf': 'image/wmf',
};

function getElementsByTagLocal(node, localName) {
  const out = [];
  if (!node) return out;
  const walk = (n) => {
    if (n.nodeType === 1) {
      const ln = n.localName || n.nodeName.split(':').pop();
      if (ln === localName) out.push(n);
    }
    for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
  };
  walk(node);
  return out;
}

function getDirectChildrenByLocal(node, localName) {
  const out = [];
  if (!node) return out;
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 1) {
      const ln = c.localName || c.nodeName.split(':').pop();
      if (!localName || ln === localName) out.push(c);
    }
  }
  return out;
}

function getAttr(el, name) {
  if (!el || !el.attributes) return '';
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i];
    const ln = a.localName || a.name.split(':').pop();
    if (a.name === name || ln === name) return a.value;
  }
  return '';
}

function saveMediaAsset(buffer, originalPath) {
  const ext = path.extname(originalPath).toLowerCase() || '.png';
  const sha = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 16);
  const safeBase = path.basename(originalPath, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${sha}-${safeBase}${ext}`;
  const destPath = path.join(UPLOAD_MEDIA_DIR, filename);
  if (!fs.existsSync(destPath)) {
    fs.writeFileSync(destPath, buffer);
  }
  const url = `/uploads/media/${filename}`;
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  const existing = db.prepare('SELECT id FROM media WHERE sha256 = ?').get(sha);
  if (!existing) {
    db.prepare(
      `INSERT INTO media (id, filename, original_name, mime_type, size_bytes, sha256, url, tags_json, enhanced, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      `med-${Date.now()}-${sha.slice(0, 6)}`,
      filename,
      path.basename(originalPath),
      mime,
      buffer.length,
      sha,
      url,
      JSON.stringify(['docx-import']),
      Date.now()
    );
  }
  return { url, filename, sha, mime, originalName: path.basename(originalPath) };
}

function isHeadingParagraph(text, pStyle, isBold, outlineLvl) {
  const clean = text.trim();
  if (!clean || clean.length > 110) return false;
  if (/^heading\s*[1-3]/i.test(pStyle) || /^title$/i.test(pStyle)) return true;
  if (outlineLvl !== '' && Number(outlineLvl) <= 2) return true;
  if (/^(\d+(\.\d+)*\.?\s+)?(abstract|introduction|problem statement|proposed solution|proposed model|block diagram|architecture|system architecture|methodology|implementation|algorithm|results|experimental results|real[- ]time applications|applications|future scope|conclusion|references)\b/i.test(clean)) {
    return true;
  }
  if (isBold && clean.length <= 65 && !/[.!?]$/.test(clean) && clean.split(/\s+/).length <= 8) {
    return true;
  }
  return false;
}

function isDiagramLabelCandidate(text, align, prevBlock) {
  const clean = text.trim();
  if (!clean || clean.length > 42) return false;
  if (/[.!?]$/.test(clean)) return false;
  const wordCount = clean.split(/\s+/).length;
  if (wordCount > 4) return false;
  // General structural rule: short centered label OR short label right after an arrow/figure
  if (align === 'center' && wordCount <= 3) return true;
  if (prevBlock && (prevBlock.type === 'arrow' || prevBlock.type === 'figure') && wordCount <= 3) return true;
  return false;
}

function isCaptionText(text, pStyle, isItalic) {
  const clean = text.trim();
  if (!clean || clean.length > 220) return false;
  if (/caption/i.test(pStyle)) return true;
  if (/^(figure|fig\.?|table|illustrative|diagram|chart)\s*[\d:.]/i.test(clean)) return true;
  if (/^illustrative\b/i.test(clean)) return true;
  if (isItalic && clean.length <= 130 && !/[?]$/.test(clean)) return true;
  return false;
}

function detectSectionKey(title) {
  const t = String(title || '').toLowerCase();
  if (t.includes('abstract')) return 'abstract';
  if (t.includes('intro')) return 'introduction';
  if (t.includes('diagram') || t.includes('architect') || t.includes('workflow')) return 'architecture';
  if (t.includes('algorithm') || t.includes('method') || t.includes('model')) return 'algorithm';
  if (t.includes('result') || t.includes('evaluat')) return 'results';
  if (t.includes('application')) return 'applications';
  if (t.includes('conclu')) return 'conclusion';
  if (t.includes('refer')) return 'references';
  return 'custom';
}

/**
 * General post-import pagination & blank-space audit (620x812 book geometry).
 * Checks that every non-last page fills cleanly without leaving large blank gaps.
 */
export function auditDocumentLayout(sections = [], blocks = []) {
  const BUDGET = 656;
  const flat = [];
  flat.push({ type: 'chapterOpener', hasPoster: blocks.some((b) => b.type === 'figure' || b.type === 'flowFigure') });
  for (const s of sections) {
    flat.push({ type: 'heading', text: s.title });
    for (const b of s.blocks || []) flat.push(b);
  }

  const estH = (b) => {
    if (b.type === 'chapterOpener') return b.hasPoster ? 410 : 120;
    if (b.type === 'heading') return 42;
    if (b.type === 'subheading') return 28;
    if (b.type === 'label') return 24;
    if (b.type === 'arrow') return 42;
    if (b.type === 'figure') return 310;
    if (b.type === 'flowFigure') return (b.steps || []).filter((x) => x.type === 'figure').length * 245 + 40;
    if (b.type === 'table') return Math.min(400, ((b.rows || []).length + 1) * 32 + 24);
    const chars = String(b.text || '').length;
    return Math.max(24, Math.ceil(chars / 88) * 18 + 8);
  };

  const pagesUsed = [];
  let used = 0;
  for (const b of flat) {
    const h = estH(b);
    if (b.type === 'paragraph' && used + h > BUDGET && BUDGET - used >= 40) {
      // Paragraph splits smoothly across pages in the reader — fills current page!
      pagesUsed.push(BUDGET - 8);
      used = Math.max(24, h - (BUDGET - used));
    } else if (used > 0 && used + h > BUDGET) {
      pagesUsed.push(used);
      used = Math.min(BUDGET, h);
    } else {
      used += h;
    }
  }
  if (used > 0) pagesUsed.push(Math.min(BUDGET, used));

  const nonLastBlank = pagesUsed.slice(0, -1).map((u, idx) => ({
    page: idx + 1,
    usedPct: Math.round((u / BUDGET) * 100),
    blankPct: Math.max(0, Math.round(((BUDGET - u) / BUDGET) * 100)),
  }));
  const maxNonLastBlankPct = nonLastBlank.reduce((m, p) => Math.max(m, p.blankPct), 0);
  const emptySections = sections.filter((s) => !s.blocks || s.blocks.length === 0).map((s) => s.title);

  return {
    estimatedPages: pagesUsed.length,
    maxNonLastBlankPct,
    pagesWithHighBlank: nonLastBlank.filter((p) => p.blankPct > 18),
    emptySections,
  };
}

export async function parseDocxInDocumentOrder(buffer, originalFileName = 'document.docx') {
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Invalid .docx file: word/document.xml not found');
  }

  const docXmlStr = await docXmlFile.async('string');
  const parser = new DOMParser();
  const docDom = parser.parseFromString(docXmlStr, 'text/xml');

  // 1. Parse relationships (rId -> word/media/...)
  const relMap = {};
  const relsFile = zip.file('word/_rels/document.xml.rels');
  if (relsFile) {
    const relsStr = await relsFile.async('string');
    const relsDom = parser.parseFromString(relsStr, 'text/xml');
    const relNodes = getElementsByTagLocal(relsDom, 'Relationship');
    for (const r of relNodes) {
      const id = getAttr(r, 'Id');
      const target = getAttr(r, 'Target');
      if (id && target) {
        const normalized = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\.\//, '')}`;
        relMap[id] = normalized;
      }
    }
  }

  // 2. Parse numbering.xml for ordered vs bullet lists
  const numFmtMap = {};
  const numFile = zip.file('word/numbering.xml');
  if (numFile) {
    const numStr = await numFile.async('string');
    const numDom = parser.parseFromString(numStr, 'text/xml');
    const abstractMap = {};
    for (const an of getElementsByTagLocal(numDom, 'abstractNum')) {
      const aid = getAttr(an, 'abstractNumId');
      const lvl = getElementsByTagLocal(an, 'lvl')[0];
      const fmtEl = lvl ? getElementsByTagLocal(lvl, 'numFmt')[0] : null;
      if (aid && fmtEl) abstractMap[aid] = getAttr(fmtEl, 'val') || 'bullet';
    }
    for (const n of getElementsByTagLocal(numDom, 'num')) {
      const nid = getAttr(n, 'numId');
      const aidEl = getElementsByTagLocal(n, 'abstractNumId')[0];
      const aid = aidEl ? getAttr(aidEl, 'val') : '';
      if (nid && aid && abstractMap[aid]) numFmtMap[nid] = abstractMap[aid];
    }
  }

  // 3. Collect all media files present in word/media/
  const mediaFilesInDoc = Object.keys(zip.files).filter(
    (k) => k.startsWith('word/media/') && !zip.files[k].dir
  );
  const mediaSavedMap = {};
  for (const mediaPath of mediaFilesInDoc) {
    const mBuf = await zip.file(mediaPath).async('nodebuffer');
    mediaSavedMap[mediaPath] = saveMediaAsset(mBuf, mediaPath);
  }

  const mediaReferenced = new Set();
  const warnings = [];
  const foundCounts = { paragraphs: 0, headings: 0, images: 0, tables: 0, lists: 0, arrows: 0, captions: 0 };

  const body = getElementsByTagLocal(docDom, 'body')[0];
  if (!body) throw new Error('word/document.xml has no w:body');

  const rawBlocks = [];
  let docTitle = '';
  let authorLine = '';

  const extractParagraphRuns = (pNode) => {
    const pPr = getDirectChildrenByLocal(pNode, 'pPr')[0];
    const pStyleEl = pPr ? getDirectChildrenByLocal(pPr, 'pStyle')[0] : null;
    const pStyle = pStyleEl ? getAttr(pStyleEl, 'val') : '';
    const jcEl = pPr ? getDirectChildrenByLocal(pPr, 'jc')[0] : null;
    const align = jcEl ? getAttr(jcEl, 'val') : 'left';
    const outlineEl = pPr ? getDirectChildrenByLocal(pPr, 'outlineLvl')[0] : null;
    const outlineLvl = outlineEl ? getAttr(outlineEl, 'val') : '';
    const numPr = pPr ? getDirectChildrenByLocal(pPr, 'numPr')[0] : null;
    const numIdEl = numPr ? getDirectChildrenByLocal(numPr, 'numId')[0] : null;
    const numId = numIdEl ? getAttr(numIdEl, 'val') : '';
    const ilvlEl = numPr ? getDirectChildrenByLocal(numPr, 'ilvl')[0] : null;
    const listLevel = ilvlEl ? Number(getAttr(ilvlEl, 'val') || 0) : 0;

    let textParts = [];
    let htmlParts = [];
    let hasBold = false;
    let allBold = true;
    let allItalic = true;
    let hasText = false;
    const images = [];

    const walkRuns = (container) => {
      for (let c = container.firstChild; c; c = c.nextSibling) {
        if (c.nodeType !== 1) continue;
        const ln = c.localName || c.nodeName.split(':').pop();

        if (ln === 'r') {
          const rPr = getDirectChildrenByLocal(c, 'rPr')[0];
          const b = Boolean(rPr && getDirectChildrenByLocal(rPr, 'b').length);
          const i = Boolean(rPr && getDirectChildrenByLocal(rPr, 'i').length);
          const u = Boolean(rPr && getDirectChildrenByLocal(rPr, 'u').length);
          const vert = rPr ? getDirectChildrenByLocal(rPr, 'vertAlign')[0] : null;
          const vertVal = vert ? getAttr(vert, 'val') : '';

          // Check text, br, tab, drawing, pict, object inside this run in order
          for (let rc = c.firstChild; rc; rc = rc.nextSibling) {
            if (rc.nodeType !== 1) continue;
            const rln = rc.localName || rc.nodeName.split(':').pop();
            if (rln === 't') {
              const txt = rc.textContent || '';
              if (txt.trim()) {
                hasText = true;
                if (b) hasBold = true;
                else allBold = false;
                if (!i) allItalic = false;
              }
              textParts.push(txt);
              let h = txt
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
              if (b) h = `<strong>${h}</strong>`;
              if (i) h = `<em>${h}</em>`;
              if (u) h = `<u>${h}</u>`;
              if (vertVal === 'superscript') h = `<sup>${h}</sup>`;
              if (vertVal === 'subscript') h = `<sub>${h}</sub>`;
              htmlParts.push(h);
            } else if (rln === 'br') {
              const brType = getAttr(rc, 'type');
              if (brType === 'page') {
                // explicit page break hint
              } else {
                textParts.push('\n');
                htmlParts.push('<br/>');
              }
            } else if (rln === 'tab') {
              textParts.push(' ');
              htmlParts.push(' ');
            } else if (rln === 'drawing' || rln === 'pict' || rln === 'object') {
              // Extract blips / imagedata
              const blips = [
                ...getElementsByTagLocal(rc, 'blip'),
                ...getElementsByTagLocal(rc, 'imagedata'),
              ];
              const extentEl = getElementsByTagLocal(rc, 'extent')[0];
              const cx = extentEl ? Number(getAttr(extentEl, 'cx') || 0) : 0;
              const cy = extentEl ? Number(getAttr(extentEl, 'cy') || 0) : 0;
              const widthPx = cx ? Math.round(cx / 9525) : 0;
              const heightPx = cy ? Math.round(cy / 9525) : 0;

              for (const blip of blips) {
                const rId = getAttr(blip, 'embed') || getAttr(blip, 'id');
                if (rId && relMap[rId] && mediaSavedMap[relMap[rId]]) {
                  const mediaPath = relMap[rId];
                  mediaReferenced.add(mediaPath);
                  foundCounts.images += 1;
                  images.push({
                    mediaPath,
                    asset: mediaSavedMap[mediaPath],
                    widthPx,
                    heightPx,
                    align,
                  });
                }
              }
              // Check textboxes inside drawing (wps / w:txbxContent)
              for (const tb of getElementsByTagLocal(rc, 'txbxContent')) {
                for (const tp of getDirectChildrenByLocal(tb, 'p')) {
                  const sub = extractParagraphRuns(tp);
                  if (sub.text) textParts.push(sub.text);
                  if (sub.images.length) images.push(...sub.images);
                }
              }
            }
          }
        } else if (ln === 'hyperlink') {
          walkRuns(c);
        } else if (ln === 'sdt') {
          const content = getDirectChildrenByLocal(c, 'sdtContent')[0];
          if (content) walkRuns(content);
        }
      }
    };

    walkRuns(pNode);

    const text = textParts.join('').replace(/\s+\n/g, '\n').trim();
    const html = htmlParts.join('').trim();
    return {
      text,
      html,
      pStyle,
      align,
      outlineLvl,
      numId,
      listLevel,
      isBold: hasText && (allBold || hasBold),
      isItalic: hasText && allItalic,
      images,
    };
  };

  const processBodyElement = (el) => {
    const ln = el.localName || el.nodeName.split(':').pop();

    if (ln === 'p') {
      const p = extractParagraphRuns(el);
      foundCounts.paragraphs += 1;

      // 1) Pure arrow paragraph
      const arrowDir = ARROW_MAP[p.text];
      if (arrowDir && p.images.length === 0) {
        foundCounts.arrows += 1;
        rawBlocks.push({
          id: `blk-${rawBlocks.length + 1}`,
          type: 'arrow',
          direction: arrowDir,
          symbol: p.text,
          align: 'center',
        });
        return;
      }

      // 2) Images inside this paragraph (emit in exact document order)
      if (p.images.length > 0 && !p.text) {
        for (const img of p.images) {
          rawBlocks.push({
            id: `blk-${rawBlocks.length + 1}`,
            type: 'figure',
            src: img.asset.url,
            mediaFile: img.mediaPath,
            widthPx: img.widthPx,
            heightPx: img.heightPx,
            widthPct: 100,
            align: img.align || 'center',
            caption: '',
          });
        }
        return;
      }

      if (!p.text && p.images.length === 0) return;

      // Check Document Title at the very top of the document (don't emit as an empty section)
      if (!docTitle && rawBlocks.length === 0 && p.text.length <= 160 && (/title/i.test(p.pStyle) || p.isBold)) {
        docTitle = p.text;
        return;
      }
      if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(p.text)) {
        authorLine = authorLine ? `${authorLine} · ${p.text}` : p.text;
      }

      // 3) Check Caption directly following a figure
      const prevBlock = rawBlocks[rawBlocks.length - 1];
      if (
        prevBlock &&
        prevBlock.type === 'figure' &&
        !prevBlock.caption &&
        isCaptionText(p.text, p.pStyle, p.isItalic)
      ) {
        foundCounts.captions += 1;
        prevBlock.caption = p.text;
        return;
      }

      // 4) Check structural diagram label (short centered or adjacent to arrow/figure)
      if (isDiagramLabelCandidate(p.text, p.align, prevBlock) && !/^heading/i.test(p.pStyle)) {
        rawBlocks.push({
          id: `blk-${rawBlocks.length + 1}`,
          type: 'label',
          text: p.text,
          align: p.align || 'center',
        });
        return;
      }

      // 5) Check Heading
      if (isHeadingParagraph(p.text, p.pStyle, p.isBold, p.outlineLvl) && !p.numId) {
        foundCounts.headings += 1;
        rawBlocks.push({
          id: `blk-${rawBlocks.length + 1}`,
          type: 'heading',
          title: p.text,
          subtitle: '',
          sectionKey: detectSectionKey(p.text),
        });
        for (const img of p.images) {
          rawBlocks.push({
            id: `blk-${rawBlocks.length + 1}`,
            type: 'figure',
            src: img.asset.url,
            mediaFile: img.mediaPath,
            widthPct: 100,
            align: img.align || 'center',
            caption: '',
          });
        }
        return;
      }

      // 6) List Item
      if (p.numId) {
        foundCounts.lists += 1;
        const fmt = numFmtMap[p.numId] || 'bullet';
        const ordered = fmt !== 'bullet';
        rawBlocks.push({
          id: `blk-${rawBlocks.length + 1}`,
          type: 'listItem',
          ordered,
          level: p.listLevel,
          marker: ordered ? '•' : '•',
          text: p.text,
          html: p.html,
        });
        return;
      }

      // 7) Regular Paragraph (plus any inline images in document order)
      rawBlocks.push({
        id: `blk-${rawBlocks.length + 1}`,
        type: 'paragraph',
        text: p.text,
        html: p.html,
        align: p.align || 'justify',
      });
      for (const img of p.images) {
        rawBlocks.push({
          id: `blk-${rawBlocks.length + 1}`,
          type: 'figure',
          src: img.asset.url,
          mediaFile: img.mediaPath,
          widthPct: 100,
          align: img.align || 'center',
          caption: '',
        });
      }
    } else if (ln === 'tbl') {
      foundCounts.tables += 1;
      const trs = getDirectChildrenByLocal(el, 'tr');
      const rows = [];
      for (const tr of trs) {
        const rowCells = [];
        for (const tc of getDirectChildrenByLocal(tr, 'tc')) {
          const tcPr = getDirectChildrenByLocal(tc, 'tcPr')[0];
          const gridSpanEl = tcPr ? getDirectChildrenByLocal(tcPr, 'gridSpan')[0] : null;
          const colSpan = gridSpanEl ? Number(getAttr(gridSpanEl, 'val') || 1) : 1;
          const cellParts = [];
          const cellImages = [];
          for (const cp of getDirectChildrenByLocal(tc, 'p')) {
            const sub = extractParagraphRuns(cp);
            if (sub.text) cellParts.push(sub.text);
            for (const img of sub.images) cellImages.push(img.asset.url);
          }
          rowCells.push({
            text: cellParts.join('\n'),
            images: cellImages,
            colSpan,
          });
        }
        rows.push(rowCells);
      }
      const headers = rows.length > 0 ? rows[0].map((c) => c.text) : [];
      const bodyRows = rows.length > 1 ? rows.slice(1) : [];
      rawBlocks.push({
        id: `blk-${rawBlocks.length + 1}`,
        type: 'table',
        headers,
        rows: bodyRows.map((r) => r.map((c) => c.text)),
        richRows: rows,
      });
    } else if (ln === 'sdt') {
      const content = getDirectChildrenByLocal(el, 'sdtContent')[0];
      if (content) {
        for (let sc = content.firstChild; sc; sc = sc.nextSibling) {
          if (sc.nodeType === 1) processBodyElement(sc);
        }
      }
    }
  };

  for (let child = body.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 1) processBodyElement(child);
  }

  // 4. Promote any short text block sitting directly before [figure -> arrow] into a diagram label
  for (let k = 0; k < rawBlocks.length - 2; k++) {
    const cur = rawBlocks[k];
    const nxt = rawBlocks[k + 1];
    const nxt2 = rawBlocks[k + 2];
    if (
      (cur.type === 'paragraph' || cur.type === 'heading') &&
      nxt.type === 'figure' &&
      nxt2.type === 'arrow' &&
      String(cur.text || cur.title || '').split(/\s+/).length <= 4
    ) {
      rawBlocks[k] = {
        id: cur.id,
        type: 'label',
        text: cur.text || cur.title,
        align: cur.align || 'center',
      };
    }
  }

  // 5. Group [label?] [figure] [arrow] [label?] [figure] ... [caption?] into Flow Figure blocks!
  const groupedBlocks = [];
  let i = 0;
  while (i < rawBlocks.length) {
    const cur = rawBlocks[i];
    // Look ahead for a sequence containing >=2 figures connected by labels/arrows
    if (cur.type === 'label' || cur.type === 'figure') {
      let j = i;
      let figCount = 0;
      let arrowCount = 0;
      const steps = [];
      let caption = '';

      while (j < rawBlocks.length) {
        const b = rawBlocks[j];
        if (b.type === 'label' || b.type === 'arrow' || b.type === 'figure') {
          if (b.type === 'figure') figCount += 1;
          if (b.type === 'arrow') arrowCount += 1;
          steps.push(b);
          if (b.type === 'figure' && b.caption) caption = b.caption;
          j += 1;
        } else {
          break;
        }
      }

      if (figCount >= 2 && arrowCount >= 1) {
        // Check if next block is a standalone caption paragraph
        if (j < rawBlocks.length && rawBlocks[j].type === 'paragraph' && rawBlocks[j].text.length <= 160 && /^illustrative|^figure|^fig/i.test(rawBlocks[j].text)) {
          caption = rawBlocks[j].text;
          foundCounts.captions += 1;
          j += 1;
        }
        groupedBlocks.push({
          id: `blk-flow-${groupedBlocks.length + 1}`,
          type: 'flowFigure',
          layout: 'vertical',
          steps,
          caption,
        });
        i = j;
        continue;
      }
    }
    groupedBlocks.push(cur);
    i += 1;
  }

  // 5. Build structured Sections (Project > Sections by heading > Blocks)
  const sections = [];
  let currentSection = {
    id: 'sec-intro',
    title: 'Overview',
    sectionKey: 'abstract',
    visible: true,
    blocks: [],
  };

  for (const blk of groupedBlocks) {
    if (blk.type === 'heading') {
      if (currentSection.blocks.length > 0 || currentSection.title !== 'Overview') {
        sections.push(currentSection);
      }
      currentSection = {
        id: `sec-${sections.length + 1}`,
        title: blk.title,
        sectionKey: blk.sectionKey || 'custom',
        visible: true,
        blocks: [],
      };
    } else {
      currentSection.blocks.push(blk);
    }
  }
  if (currentSection.blocks.length > 0 || sections.length === 0) {
    sections.push(currentSection);
  }

  // 6. Compute Import Report
  const unreferencedMedia = mediaFilesInDoc.filter((m) => !mediaReferenced.has(m));
  if (unreferencedMedia.length > 0) {
    warnings.push(
      `${unreferencedMedia.length} embedded image(s) in word/media were not referenced in document.xml: ${unreferencedMedia.map((m) => path.basename(m)).join(', ')}`
    );
  }

  const importedCounts = {
    paragraphs: groupedBlocks.filter((b) => b.type === 'paragraph').length,
    headings: sections.length,
    images:
      groupedBlocks.filter((b) => b.type === 'figure').length +
      groupedBlocks
        .filter((b) => b.type === 'flowFigure')
        .reduce((acc, f) => acc + f.steps.filter((s) => s.type === 'figure').length, 0),
    tables: groupedBlocks.filter((b) => b.type === 'table').length,
    lists: groupedBlocks.filter((b) => b.type === 'listItem').length,
    arrows:
      groupedBlocks.filter((b) => b.type === 'arrow').length +
      groupedBlocks
        .filter((b) => b.type === 'flowFigure')
        .reduce((acc, f) => acc + f.steps.filter((s) => s.type === 'arrow').length, 0),
    captions:
      groupedBlocks.filter((b) => (b.type === 'figure' || b.type === 'flowFigure') && b.caption).length,
    flowFigures: groupedBlocks.filter((b) => b.type === 'flowFigure').length,
  };

  const pageAudit = auditDocumentLayout(sections, groupedBlocks);
  if (pageAudit.emptySections.length > 0) {
    warnings.push(`Empty section(s) with no body blocks: ${pageAudit.emptySections.join(', ')}`);
  }
  if (pageAudit.pagesWithHighBlank.length > 0) {
    warnings.push(
      `Layout notice: ${pageAudit.pagesWithHighBlank.length} non-last page(s) may have >18% blank space due to large unbreakable blocks (max ${pageAudit.maxNonLastBlankPct}%).`
    );
  }

  const finalTitle =
    docTitle ||
    path.basename(originalFileName, path.extname(originalFileName)).replace(/[_-]+/g, ' ').trim();

  const firstFig = groupedBlocks.find((b) => b.type === 'figure')?.src || '';

  return {
    title: finalTitle,
    author: authorLine,
    department: 'AI & ML',
    sourceFileName: originalFileName,
    thumbnail: firstFig,
    sections,
    blocks: groupedBlocks,
    report: {
      foundCounts,
      importedCounts,
      mediaFilesInDoc: mediaFilesInDoc.map((m) => path.basename(m)),
      mediaReferenced: Array.from(mediaReferenced).map((m) => path.basename(m)),
      unreferencedMedia: unreferencedMedia.map((m) => path.basename(m)),
      pageAudit,
      warnings,
    },
  };
}
