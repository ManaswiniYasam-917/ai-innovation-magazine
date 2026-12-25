import mammoth from 'mammoth';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function guessMimeFromExt(filePath) {
  const ext = String(filePath || '').split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'bmp') return 'image/bmp';
  return 'image/png';
}

/**
 * Extracts original full-quality media files directly from `word/media/` inside a .docx archive
 * (never downscaled thumbnails or resized previews), sorted naturally in document order.
 */
async function extractDocxOriginalMedia(arrayBuffer) {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const mediaNames = Object.keys(zip.files)
      .filter((name) => /^word\/media\/.+\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const out = [];
    for (const name of mediaNames.slice(0, 10)) {
      const entry = zip.files[name];
      if (!entry || entry.dir) continue;
      const base64 = await entry.async('base64');
      const mime = guessMimeFromExt(name);
      out.push({
        name: name.replace(/^word\/media\//, ''),
        dataUrl: `data:${mime};base64,${base64}`,
      });
    }
    return out;
  } catch {
    return [];
  }
}

const SECTION_PATTERNS = [
  { key: 'abstract', regex: /^(?:\d+[\.\)]\s*)?(?:abstract|executive summary|summary)\b/i },
  { key: 'introduction', regex: /^(?:\d+[\.\)]\s*)?(?:introduction|background|overview|problem statement|motivation|objectives?)\b/i },
  { key: 'architecture', regex: /^(?:\d+[\.\)]\s*)?(?:block diagram|architecture|system architecture|system design|proposed system|system components|methodology diagram|workflow)\b/i },
  { key: 'algorithm', regex: /^(?:\d+[\.\)]\s*)?(?:algorithm|proposed model|methodology|implementation|working|approach|model|modules?|system implementation|technologies used)\b/i },
  { key: 'results', regex: /^(?:\d+[\.\)]\s*)?(?:results?|experimental results?|evaluation|performance|observations?|comparison|discussion|analysis|testing|output)\b/i },
  { key: 'applications', regex: /^(?:\d+[\.\)]\s*)?(?:real[\s-]?time applications?|applications?|use cases?|practical applications?|advantages?)\b/i },
  { key: 'conclusion', regex: /^(?:\d+[\.\)]\s*)?(?:conclusion|future scope|future work|summary and conclusion|closing|references?)\b/i },
];

function cleanLine(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function detectHeadingSection(line) {
  const cleaned = cleanLine(line).replace(/^###\s+/, '');
  if (!cleaned || cleaned.length > 72) return null;
  // Exclude sentences ending with a period unless very short
  if (cleaned.endsWith('.') && cleaned.length > 36) return null;
  for (const item of SECTION_PATTERNS) {
    if (item.regex.test(cleaned)) {
      return item.key;
    }
  }
  return null;
}

function extractMetadataFromLines(lines, fallbackTitle) {
  let title = '';
  let department = '';
  let guide = '';
  const students = [];

  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const line = cleanLine(lines[i]).replace(/^###\s+/, '').replace(/^\*\*|\*\*$/g, '');
    if (!line) continue;

    if (/^title\s*[:\-]/i.test(line)) {
      const val = cleanLine(line.replace(/^title\s*[:\-]\s*/i, ''));
      if (val) title = val;
      continue;
    }
    if (/^(?:department|dept)\s*[:\-]/i.test(line)) {
      department = cleanLine(line.replace(/^(?:department|dept)\s*[:\-]\s*/i, ''));
      continue;
    }
    if (/^(?:guide|supervisor|mentor|under the guidance of)\s*[:\-]?/i.test(line)) {
      const val = cleanLine(line.replace(/^(?:guide|supervisor|mentor|under the guidance of)\s*[:\-]?\s*/i, ''));
      if (val) guide = val;
      continue;
    }
    if (/^(?:team members?|students?|submitted by|authors?)\s*[:\-]/i.test(line)) {
      const val = cleanLine(line.replace(/^(?:team members?|students?|submitted by|authors?)\s*[:\-]\s*/i, ''));
      if (val) students.push(val);
      continue;
    }
    // Roll number pattern heuristic (e.g., 22A91A0501 / 21BQ1A4201)
    if (/\b\d{2}[A-Z]{2}\d[A-Z]\d{2,4}\b/i.test(line) && line.length < 90) {
      students.push(line);
      continue;
    }
    if (
      !title &&
      line.length >= 6 &&
      line.length <= 120 &&
      !/rvr\s*nri|deemed to be|ugc act|pothavarappadu|vijayawada|contents of presentation|abstract/i.test(line)
    ) {
      title = line;
    }
  }

  return {
    title: title || fallbackTitle.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(),
    department,
    guide,
    students: students.slice(0, 8),
  };
}

function extractStructuredLinesFromHtml(html) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const nodes = Array.from(doc.body.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li'));
    const out = [];
    for (const el of nodes) {
      // Skip elements nested inside tables (tables are extracted separately)
      if (el.closest('table')) continue;
      // Skip <p> nested directly inside <li> to avoid duplicating list items
      if (el.tagName === 'P' && el.closest('li')) continue;
      const text = cleanLine(el.textContent);
      if (!text) continue;
      const isHeadingTag = /^H[1-6]$/.test(el.tagName);
      const firstStrong = el.querySelector('strong, b');
      const strongText = firstStrong ? cleanLine(firstStrong.textContent) : '';
      const isFullyBold = Boolean(strongText && strongText.length >= text.length - 2 && text.length <= 80);

      if (isHeadingTag || isFullyBold) {
        out.push(`### ${text}`);
      } else if (firstStrong && strongText && text.startsWith(strongText) && strongText.length <= 48 && text.length > strongText.length + 2) {
        const rest = text.slice(strongText.length).trim();
        const prefix = el.tagName === 'LI' ? '• ' : '';
        out.push(`${prefix}**${strongText}** ${rest}`);
      } else {
        out.push(el.tagName === 'LI' ? `• ${text}` : text);
      }
    }
    return out.join('\n');
  } catch {
    return '';
  }
}

function isDocxSideHeadingLine(line) {
  const s = cleanLine(line);
  if (!s || s.length < 3 || s.length > 72) return false;
  if (/^https?:\/\/|@/.test(s)) return false;
  if (s.startsWith('### ')) return true;
  if (/^\d+(?:\.\d+)*\.?\s+[A-Z][A-Za-z0-9\s,&/\-()]{2,56}$/.test(s) && !s.endsWith('.')) return true;
  if (/^[A-Z][A-Za-z0-9\s,&/\-()]{2,56}:$/.test(s)) return true;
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

function splitIntoSections(rawText, htmlTables = []) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const buckets = {
    abstract: [],
    introduction: [],
    architecture: [],
    algorithm: [],
    results: [],
    applications: [],
    conclusion: [],
    extra: [],
  };

  let current = null;
  for (const line of lines) {
    const plain = line.replace(/^###\s+/, '');
    const detected = detectHeadingSection(plain);
    if (detected) {
      current = detected;
      // Preserve subheading labels like "Problem Statement:" inside the section
      if (!/^(?:abstract|introduction|block diagram|architecture|algorithm|proposed model|results?|real[\s-]?time applications?|conclusion)$/i.test(plain.replace(/^\d+[\.\)]\s*/, '').replace(/:$/, '').trim())) {
        buckets[current].push(`### ${plain}`);
      }
      continue;
    }
    const outLine = line.startsWith('### ') ? line : isDocxSideHeadingLine(line) ? `### ${line}` : line;
    if (current) {
      buckets[current].push(outLine);
    } else {
      buckets.extra.push(outLine);
    }
  }

  const joinSection = (arr) => arr.join('\n\n').trim();

  // If no clear section headings were detected, distribute paragraphs sequentially
  // without dropping or inventing any content.
  const matchedCount = ['abstract', 'introduction', 'architecture', 'algorithm', 'results', 'applications', 'conclusion'].filter(
    (k) => buckets[k].length > 0
  ).length;

  if (matchedCount === 0 && buckets.extra.length > 0) {
    buckets.abstract = buckets.extra.slice(0, Math.min(2, buckets.extra.length));
    if (buckets.extra.length > 2) buckets.introduction = buckets.extra.slice(2, 6);
    if (buckets.extra.length > 6) buckets.architecture = buckets.extra.slice(6, 9);
    if (buckets.extra.length > 9) buckets.algorithm = buckets.extra.slice(9, 13);
    if (buckets.extra.length > 13) buckets.results = buckets.extra.slice(13, 17);
    if (buckets.extra.length > 17) buckets.applications = buckets.extra.slice(17, 20);
    if (buckets.extra.length > 20) buckets.conclusion = buckets.extra.slice(20);
  }

  // Pull references separately if embedded at the end of conclusion
  let conclusionText = joinSection(buckets.conclusion);
  let referencesText = '';
  const refSplit = conclusionText.split(/\n\n(?:###\s*)?(?:\d+[\.\)]\s*)?references?\b\s*:?\s*\n\n?/i);
  if (refSplit.length > 1) {
    conclusionText = refSplit[0].trim();
    referencesText = refSplit.slice(1).join('\n\n').trim();
  }

  const summarySource = joinSection(buckets.abstract) || joinSection(buckets.introduction) || buckets.extra.join(' ');
  const summary =
    cleanLine(summarySource).length > 200
      ? cleanLine(summarySource).slice(0, 197).trim() + '...'
      : cleanLine(summarySource) || 'Uploaded project document formatted to the official college template.';

  return {
    lines,
    summary,
    abstract: joinSection(buckets.abstract),
    introduction: joinSection(buckets.introduction),
    architecture: joinSection(buckets.architecture),
    algorithm: joinSection(buckets.algorithm),
    results: joinSection(buckets.results),
    comparisonTable: htmlTables[0] || null,
    applications: joinSection(buckets.applications),
    conclusion: conclusionText,
    references: referencesText,
    unmappedNotes: matchedCount > 0 ? '' : '',
  };
}

function extractTablesFromHtml(html) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const tables = Array.from(doc.querySelectorAll('table'));
    return tables
      .map((table) => {
        const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('th, td')).map((cell) => cleanLine(cell.textContent))
        );
        const nonEmpty = rows.filter((r) => r.some(Boolean));
        if (nonEmpty.length < 2) return null;
        return {
          headers: nonEmpty[0],
          rows: nonEmpty.slice(1, 12),
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function parseProjectDocument(file) {
  const name = file?.name || 'document';
  const ext = name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'doc') {
    throw new Error(
      'Legacy binary .doc files cannot be parsed directly in the browser. Please re-save it in Word as .docx or .pdf (or paste the text below).'
    );
  }

  let rawText = '';
  let images = [];
  let imageNames = [];
  let tables = [];

  if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    // 1) Read ORIGINAL full-quality bytes directly from word/media/
    const rawMedia = await extractDocxOriginalMedia(arrayBuffer);
    const fallbackImages = [];

    const htmlResult = await mammoth.convertToHtml(
      { arrayBuffer },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          const base64 = await image.read('base64');
          const dataUrl = `data:${image.contentType};base64,${base64}`;
          if (fallbackImages.length < 10) {
            fallbackImages.push(dataUrl);
          }
          return { src: dataUrl };
        }),
      }
    );
    const textResult = await mammoth.extractRawText({ arrayBuffer });
    const structuredFromHtml = extractStructuredLinesFromHtml(htmlResult.value || '');
    rawText = structuredFromHtml || textResult.value || '';

    if (rawMedia.length > 0) {
      images = rawMedia.map((m) => m.dataUrl);
      imageNames = rawMedia.map((m) => m.name);
    } else {
      images = fallbackImages;
      imageNames = fallbackImages.map((_, idx) => `figure-${idx + 1}`);
    }
    tables = extractTablesFromHtml(htmlResult.value || '');
  } else if (ext === 'pdf') {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pageTexts = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      let lastY = null;
      let lineBuf = [];
      const lines = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = Math.round(item.transform[5]);
        if (lastY !== null && Math.abs(y - lastY) > 6) {
          lines.push(lineBuf.join(' ').trim());
          lineBuf = [];
        }
        lineBuf.push(item.str);
        lastY = y;
      }
      if (lineBuf.length) lines.push(lineBuf.join(' ').trim());
      pageTexts.push(lines.filter(Boolean).join('\n'));
    }
    rawText = pageTexts.join('\n\n');

    // Render page 1 at ~300 dpi equivalent (scale 3.0) as lossless PNG for crisp vector text/diagrams
    try {
      const page1 = await pdf.getPage(1);
      const viewport = page1.getViewport({ scale: 2.5 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      await page1.render({ canvasContext: ctx, viewport }).promise;
      images.push(canvas.toDataURL('image/png'));
      imageNames.push('pdf-page-1.png');
    } catch {
      // Optional thumbnail render failure is non-fatal
    }
  } else if (['txt', 'md', 'csv'].includes(ext)) {
    rawText = await file.text();
  } else {
    throw new Error(`Unsupported file type ".${ext}". Please upload a .docx, .pdf, .txt, or .md document.`);
  }

  const parsed = splitIntoSections(rawText, tables);
  const meta = extractMetadataFromLines(parsed.lines, name);

  return {
    title: meta.title,
    department: meta.department,
    guide: meta.guide,
    studentsText: meta.students.join('\n'),
    summary: parsed.summary,
    abstract: parsed.abstract,
    introduction: parsed.introduction,
    architecture: parsed.architecture,
    algorithm: parsed.algorithm,
    results: parsed.results,
    comparisonTable: parsed.comparisonTable,
    applications: parsed.applications,
    conclusion: parsed.conclusion,
    references: parsed.references,
    thumbnail: images[0] || '',
    coverLogo: images[0] || '',
    architectureImage: images[1] || '',
    resultImages: images.slice(2, 8),
    extractedImages: images,
    extractedImageNames: imageNames,
    sourceFileName: name,
    rawCharacterCount: rawText.length,
  };
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}
