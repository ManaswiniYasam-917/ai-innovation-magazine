import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { auditDocumentLayout } from './docxParser.js';

const ARROW_RE = /^[↓⬇⇓⇩→➡⇒➔➜➝➞↑⬆⇑←⬅⇐↔↕]$/;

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

function isPdfHeading(lineText, fontSize, medianSize) {
  const clean = lineText.trim();
  if (!clean || clean.length > 105) return false;
  if (fontSize >= medianSize * 1.16 && !/[.!?]$/.test(clean) && clean.split(/\s+/).length <= 10) return true;
  if (/^(\d+(\.\d+)*\.?\s+)?(abstract|introduction|problem statement|proposed solution|proposed model|block diagram|architecture|system architecture|methodology|implementation|algorithm|results|experimental results|real[- ]time applications|applications|future scope|conclusion|references)\b/i.test(clean)) {
    return true;
  }
  return false;
}

export async function parsePdfInReadingOrder(buffer, originalFileName = 'document.pdf') {
  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({ data: uint8, useSystemFonts: true });
  const pdf = await loadingTask.promise;

  const lines = [];
  const fontSizes = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const rowBuckets = new Map();

    for (const item of tc.items || []) {
      const str = String(item.str || '');
      if (!str.trim()) continue;
      const y = Math.round((item.transform?.[5] || 0) / 3) * 3;
      const x = item.transform?.[4] || 0;
      const h = Math.abs(item.height || item.transform?.[0] || 10);
      fontSizes.push(h);
      if (!rowBuckets.has(y)) rowBuckets.set(y, []);
      rowBuckets.get(y).push({ x, str, h });
    }

    const sortedYs = Array.from(rowBuckets.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const items = rowBuckets.get(y).sort((a, b) => a.x - b.x);
      const text = items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      const avgH = items.reduce((s, it) => s + it.h, 0) / Math.max(1, items.length);
      if (text) lines.push({ text, fontSize: avgH, page: p });
    }
  }

  fontSizes.sort((a, b) => a - b);
  const medianSize = fontSizes.length ? fontSizes[Math.floor(fontSizes.length / 2)] : 10;

  const blocks = [];
  let docTitle = '';
  let authorLine = '';
  let paraBuffer = [];

  const flushPara = () => {
    if (!paraBuffer.length) return;
    const joined = paraBuffer.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) {
      blocks.push({
        id: `blk-${blocks.length + 1}`,
        type: 'paragraph',
        text: joined,
        align: 'justify',
      });
    }
    paraBuffer = [];
  };

  for (const ln of lines) {
    const t = ln.text;
    if (!docTitle && blocks.length === 0 && t.length <= 140) {
      docTitle = t;
      continue;
    }
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(t)) {
      authorLine = authorLine ? `${authorLine} · ${t}` : t;
    }

    if (ARROW_RE.test(t)) {
      flushPara();
      blocks.push({
        id: `blk-${blocks.length + 1}`,
        type: 'arrow',
        direction: t === '→' || t === '➡' || t === '⇒' ? 'right' : t === '↑' || t === '⬆' ? 'up' : t === '←' || t === '⬅' ? 'left' : 'down',
        symbol: t,
        align: 'center',
      });
      continue;
    }

    if (/^([•●▪◦\-*]|\d+[.)])\s+/.test(t)) {
      flushPara();
      blocks.push({
        id: `blk-${blocks.length + 1}`,
        type: 'listItem',
        ordered: /^\d+[.)]/.test(t),
        marker: '•',
        text: t.replace(/^([•●▪◦\-*]|\d+[.)])\s+/, ''),
      });
      continue;
    }

    if (isPdfHeading(t, ln.fontSize, medianSize)) {
      flushPara();
      blocks.push({
        id: `blk-${blocks.length + 1}`,
        type: 'heading',
        title: t,
        subtitle: '',
        sectionKey: detectSectionKey(t),
      });
      continue;
    }

    paraBuffer.push(t);
    if (/[.!?]$/.test(t) && t.length < 75) {
      flushPara();
    }
  }
  flushPara();

  // Build sections
  const sections = [];
  let curSec = { id: 'sec-1', title: 'Overview', sectionKey: 'abstract', visible: true, blocks: [] };
  for (const blk of blocks) {
    if (blk.type === 'heading') {
      if (curSec.blocks.length > 0 || curSec.title !== 'Overview') sections.push(curSec);
      curSec = {
        id: `sec-${sections.length + 1}`,
        title: blk.title,
        sectionKey: blk.sectionKey || 'custom',
        visible: true,
        blocks: [],
      };
    } else {
      curSec.blocks.push(blk);
    }
  }
  if (curSec.blocks.length > 0 || sections.length === 0) sections.push(curSec);

  const pageAudit = auditDocumentLayout(sections, blocks);
  const warnings = [];
  if (blocks.length === 0) {
    warnings.push('No selectable text found in PDF (it may be a scanned PDF). Add blocks or images manually in the Section Editor.');
  }
  if (pageAudit.pagesWithHighBlank.length > 0) {
    warnings.push(
      `Layout notice: ${pageAudit.pagesWithHighBlank.length} non-last page(s) may have >18% blank space (max ${pageAudit.maxNonLastBlankPct}%).`
    );
  }

  return {
    title: docTitle || path.basename(originalFileName, path.extname(originalFileName)).replace(/[_-]+/g, ' ').trim(),
    author: authorLine,
    department: 'AI & ML',
    sourceFileName: originalFileName,
    thumbnail: '',
    sections,
    blocks,
    report: {
      foundCounts: {
        paragraphs: blocks.filter((b) => b.type === 'paragraph').length,
        headings: sections.length,
        images: 0,
        tables: 0,
        lists: blocks.filter((b) => b.type === 'listItem').length,
        arrows: blocks.filter((b) => b.type === 'arrow').length,
        captions: 0,
      },
      importedCounts: {
        paragraphs: blocks.filter((b) => b.type === 'paragraph').length,
        headings: sections.length,
        images: 0,
        tables: 0,
        lists: blocks.filter((b) => b.type === 'listItem').length,
        arrows: blocks.filter((b) => b.type === 'arrow').length,
        captions: 0,
        flowFigures: 0,
      },
      mediaFilesInDoc: [],
      mediaReferenced: [],
      unreferencedMedia: [],
      pageAudit,
      warnings,
    },
  };
}
