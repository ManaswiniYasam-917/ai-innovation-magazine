// Per-chapter cached continuous-flow pagination for full Magazine Issues (1 to 100 chapters).
// Re-paginates only the changed chapter whenever a chapter is edited, reordered, hidden, or deleted.
import { buildContentBlocks, paginateBlocks, PAGE_HEIGHT, PAGE_PAD_BOTTOM, PAGE_PAD_TOP, PAGE_PAD_X, TYPO } from './paginator';
import { extractExecutiveSnapshot } from './snapshot';

const chapterPageCache = new Map();

export function invalidateChapterCache(chapterId) {
  if (!chapterId) {
    chapterPageCache.clear();
    return;
  }
  for (const key of chapterPageCache.keys()) {
    if (key.startsWith(`${chapterId}|`)) {
      chapterPageCache.delete(key);
    }
  }
}

function getChapterCacheKey(chapter, contentWidth, maxHeight, imageMetricsSignature, includeOpener, showAtAGlance, showPullQuotes) {
  const blocksSig = Array.isArray(chapter.blocks)
    ? `b:${chapter.blocks.length}:${chapter.blocks.map((b) => `${b.type}:${(b.text || b.title || b.src || '').length}:${b.widthPct || ''}:${b.maxHeight || ''}`).join(',')}`
    : '';
  const glanceSig = chapter.atAGlance ? JSON.stringify(chapter.atAGlance) : '';
  const sig = `${chapter.updatedAt || 0}|${chapter.title}|${chapter.author}|${chapter.authorPhoto ? chapter.authorPhoto.length : 0}|${chapter.department}|${chapter.coverLogo ? chapter.coverLogo.length : 0}|${chapter.architectureImage ? chapter.architectureImage.length : 0}|${(chapter.resultImages || []).length}|${blocksSig}|${glanceSig}`;
  return `${chapter.id}|${contentWidth}|${maxHeight}|${includeOpener ? 1 : 0}|${showAtAGlance ? 1 : 0}|${showPullQuotes ? 1 : 0}|${imageMetricsSignature}|${sig}`;
}

export function buildChapterBlocks(chapter, imageMetrics = {}, includeOpener = true, opts = {}) {
  const { showAtAGlance = true, showPullQuotes = true } = opts;
  const blocks = [];
  if (includeOpener) {
    const snap = extractExecutiveSnapshot(chapter);
    const customGlance = chapter.atAGlance || {};
    const atAGlance = showAtAGlance
      ? {
          problem: customGlance.problem !== undefined ? customGlance.problem : snap.problem,
          solution: customGlance.solution !== undefined ? customGlance.solution : snap.solution,
          technology:
            customGlance.technology !== undefined
              ? customGlance.technology
              : snap.techStack.slice(0, 4).join(', '),
          users:
            customGlance.users !== undefined
              ? customGlance.users
              : snap.targetUsers.slice(0, 2).join(', '),
        }
      : null;

    blocks.push({
      type: 'chapterOpener',
      sectionKey: 'opener',
      chapterNumber: chapter.displayNumber || chapter.order || 1,
      title: chapter.title,
      author: chapter.author || (Array.isArray(chapter.students) ? chapter.students.join(' · ') : ''),
      authorPhoto: chapter.authorPhoto || '',
      rollNo: chapter.rollNo || '',
      department: chapter.department || chapter.category || '',
      tags: chapter.tags || [],
      coverSrc: chapter.coverLogo || chapter.thumbnail || '',
      guide: chapter.guide || '',
      atAGlance,
    });
  }

  // Use inline-edited blocks when available; otherwise build from parsed fields
  let content =
    Array.isArray(chapter.blocks) && chapter.blocks.length > 0
      ? chapter.blocks.map((b, i) => ({ ...b, blockIndex: i }))
      : buildContentBlocks(chapter, imageMetrics).map((b, i) => ({
          ...b,
          id: b.id || `blk-${chapter.id}-${i}`,
          blockIndex: i,
        }));
  if (!showPullQuotes) {
    content = content.filter((b) => b.type !== 'pullQuote');
  }
  blocks.push(...content);
  return blocks;
}

/**
 * Estimates total pages for an issue card on the Home Screen without running full DOM measurement.
 */
export function estimateIssuePageCount(magazine, chapters) {
  const visible = chapters.filter((c) => !c.hidden);
  if (visible.length === 0) return 4; // Cover, Title, Contents, Thank You
  const tocPages = Math.max(1, Math.ceil(visible.length / 9));
  const editorPages = magazine.editorNote?.trim() ? 1 : 0;
  let chPages = 0;
  for (const ch of visible) {
    const textLen = [
      ch.abstract,
      ch.introduction,
      ch.architecture,
      ch.algorithm,
      ch.results,
      ch.applications,
      ch.conclusion,
      ch.references,
    ]
      .filter(Boolean)
      .join(' ').length;
    const figs = (ch.architectureImage ? 1 : 0) + (ch.resultImages?.length || 0);
    const est = Math.max(1, Math.ceil((textLen / 1800) + figs * 0.55 + 0.45)) + 1; // +1 Notes page per chapter
    chPages += est;
  }
  return 2 + tocPages + editorPages + chPages + 1;
}

/**
 * Builds the paginated page entries for an entire Magazine Issue using per-chapter caching.
 * Supports both:
 *  - chapterStart === 'new-page' (default): every chapter begins cleanly on a fresh page with its opener
 *  - chapterStart === 'continue': chapters flow seamlessly onto the same page continuously
 */
export function paginateMagazineIssue(
  magazine,
  chapters,
  { contentWidth, maxHeight, imageMetrics = {}, showEditorsNote = true, showAtAGlance = true, showPullQuotes = true }
) {
  const visibleChapters = chapters
    .filter((c) => !c.hidden)
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((c, idx) => ({ ...c, displayNumber: idx + 1 }));

  const hasEditorNote = Boolean(showEditorsNote && magazine.editorNote && magazine.editorNote.trim());
  const TOC_ROWS_PER_PAGE = 9;
  const tocPageCount = Math.max(1, Math.ceil(Math.max(1, visibleChapters.length) / TOC_ROWS_PER_PAGE));

  // Inner page index math (1-based; covers are NOT counted or numbered):
  //   Inner p.1: Our Leadership (Chairman & Vice-Chancellor)
  //   Inner p.2: Academic Leadership (Principal, Registrar & CEO)
  //   Optional Editor's Note page (before Contents!)
  //   Contents of the Issue (tocPageCount pages)
  const chapterStartPageNum = 3 + (hasEditorNote ? 1 : 0) + tocPageCount;

  const metricsSig = Object.keys(imageMetrics).length;
  const chapterEntries = [];
  const flatContentPages = [];

  if (magazine.chapterStart === 'continue') {
    // Continuous stream across all chapters
    const allBlocks = [];
    for (const ch of visibleChapters) {
      const chBlocks = buildChapterBlocks(ch, imageMetrics, true, { showAtAGlance, showPullQuotes }).map((b) => ({
        ...b,
        _chapterId: ch.id,
        _chapterNumber: ch.displayNumber,
        _chapterTitle: ch.title,
      }));
      allBlocks.push(...chBlocks);
    }

    const res = paginateBlocks(allBlocks, {
      contentWidth,
      maxHeight,
      imageMetrics,
      startPageNumber: chapterStartPageNum,
    });

    const startMap = {};
    res.pages.forEach((pg, idx) => {
      const opener = pg.items.find((it) => it.type === 'chapterOpener');
      if (opener && !startMap[opener._chapterId]) {
        startMap[opener._chapterId] = chapterStartPageNum + idx;
      }
      const ownerItem = opener || pg.items[0];
      flatContentPages.push({
        items: pg.items,
        chapterId: ownerItem?._chapterId || visibleChapters[0]?.id,
        chapterNumber: ownerItem?._chapterNumber || 1,
        chapterTitle: ownerItem?._chapterTitle || '',
        usedHeightPct: pg.usedHeightPct,
        unusedHeightPct: pg.unusedHeightPct,
      });
    });

    for (const ch of visibleChapters) {
      chapterEntries.push({
        chapter: ch,
        startPage: startMap[ch.id] || chapterStartPageNum,
        pageCount: 1,
      });
    }
  } else {
    // Default: every chapter starts on a NEW page with cached per-chapter pagination!
    let cursor = chapterStartPageNum;
    for (const ch of visibleChapters) {
      const cacheKey = getChapterCacheKey(ch, contentWidth, maxHeight, metricsSig, true, showAtAGlance, showPullQuotes);
      let res = chapterPageCache.get(cacheKey);
      if (!res) {
        const blocks = buildChapterBlocks(ch, imageMetrics, true, { showAtAGlance, showPullQuotes });
        res = paginateBlocks(blocks, {
          contentWidth,
          maxHeight,
          imageMetrics,
          startPageNumber: 1, // relative; offset below
        });
        chapterPageCache.set(cacheKey, res);
      }

      const startPage = cursor;
      const pageCount = Math.max(1, res.pages.length);
      chapterEntries.push({
        chapter: ch,
        startPage,
        pageCount,
      });

      if (res.pages.length === 0) {
        flatContentPages.push({
          items: [
            {
              type: 'chapterOpener',
              chapterNumber: ch.displayNumber,
              title: ch.title,
              author: ch.author || '',
              department: ch.department || '',
              tags: ch.tags || [],
              coverSrc: ch.coverLogo || ch.thumbnail || '',
              isTopOfPage: true,
            },
          ],
          chapterId: ch.id,
          chapterNumber: ch.displayNumber,
          chapterTitle: ch.title,
          usedHeightPct: 35,
          unusedHeightPct: 65,
        });
      } else {
        res.pages.forEach((pg) => {
          flatContentPages.push({
            items: pg.items,
            chapterId: ch.id,
            chapterNumber: ch.displayNumber,
            chapterTitle: ch.title,
            usedHeightPct: pg.usedHeightPct,
            unusedHeightPct: pg.unusedHeightPct,
          });
        });
      }

      cursor += pageCount;

      // Keep one Notes page right after every single chapter
      flatContentPages.push({
        isNotesPage: true,
        items: [],
        chapterId: ch.id,
        chapterNumber: ch.displayNumber,
        chapterTitle: ch.title,
        usedHeightPct: 100,
        unusedHeightPct: 0,
      });
      cursor += 1;
    }
  }

  return {
    visibleChapters,
    chapterEntries,
    flatContentPages,
    tocPageCount,
    hasEditorNote,
    chapterStartPageNum,
    tocRowsPerPage: TOC_ROWS_PER_PAGE,
  };
}

export { PAGE_HEIGHT, PAGE_PAD_BOTTOM, PAGE_PAD_TOP, PAGE_PAD_X, TYPO };
