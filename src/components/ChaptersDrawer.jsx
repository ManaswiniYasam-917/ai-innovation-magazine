import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FilePlus2,
  FileUp,
  GripVertical,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { DEPARTMENTS, getDepartmentColor } from '../data/magazines';

/**
 * Slide-out Edit Mode "Chapters" side panel inside the Issue Reader.
 * Supports drag-and-drop reorder, up/down reorder, inline rename/author/department edit,
 * replace document (.docx/.pdf), hide/show without deleting, delete, and Jump to chapter.
 */
export function ChaptersDrawer({
  chapters,
  chapterStartMap,
  accentColor = '#F26522',
  onClose,
  onJumpToChapter,
  onReorder,
  onUpdateChapter,
  onReplaceDocument,
  onToggleHidden,
  onDeleteChapter,
  onAddChaptersClick,
}) {
  const replaceInputRef = useRef(null);
  const [replacingId, setReplacingId] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  const sorted = [...chapters].sort((a, b) => (a.order || 0) - (b.order || 0));

  const move = (from, to) => {
    if (to < 0 || to >= sorted.length || from === to) return;
    const next = [...sorted];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onReorder(next.map((c, i) => ({ ...c, order: i + 1 })));
  };

  const startInlineEdit = (ch) => {
    setEditingId(ch.id);
    setEditDraft({
      title: ch.title || '',
      author: ch.author || (Array.isArray(ch.students) ? ch.students.join(' · ') : ''),
      department: ch.department || 'AI & ML',
    });
  };

  const commitInlineEdit = (ch) => {
    onUpdateChapter({
      ...ch,
      title: editDraft.title.trim() || ch.title,
      author: editDraft.author.trim(),
      department: editDraft.department,
      category: editDraft.department,
      updatedAt: Date.now(),
    });
    setEditingId(null);
  };

  return (
    <aside
      className="fixed inset-y-0 right-0 z-[70] w-full max-w-[380px] backdrop-blur-xl text-white border-l border-white/15 shadow-2xl flex flex-col"
      style={{ backgroundColor: 'rgba(2, 6, 23, 0.96)' }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept=".docx,.pdf,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replacingId) {
            onReplaceDocument(replacingId, f);
          }
          setReplacingId(null);
          e.target.value = '';
        }}
      />

      <div className="shrink-0 px-4 py-3.5 border-b border-white/15 flex items-center justify-between">
        <div>
          <h3 className="font-heading text-sm font-bold">Chapters ({sorted.length})</h3>
          <p className="text-[10.5px] text-slate-400">Drag to reorder · Auto-updates TOC & page numbers</p>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="shrink-0 p-3 border-b border-white/10">
        <button
          type="button"
          onClick={onAddChaptersClick}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold shadow-sm"
          style={{ backgroundColor: accentColor }}
        >
          <FilePlus2 className="w-4 h-4" />
          Import More Chapters (.docx / .pdf)
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {sorted.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/20 p-6 text-center text-xs text-slate-400">
            No chapters in this issue yet. Click &ldquo;Import More Chapters&rdquo; to add projects.
          </div>
        ) : (
          sorted.map((ch, idx) => {
            const startPage = chapterStartMap[ch.id];
            const isEditing = editingId === ch.id;
            const deptColor = getDepartmentColor(ch.department);

            return (
              <div
                key={ch.id}
                draggable={!isEditing}
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) move(dragIdx, idx);
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={`rounded-xl border p-2.5 transition-all ${
                  ch.hidden
                    ? 'bg-slate-900/50 border-white/10 opacity-60'
                    : dragIdx === idx
                    ? 'bg-indigo-950/60 border-orange-400'
                    : 'bg-white/5 hover:bg-white/10 border-white/15'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editDraft.title}
                      onChange={(e) => setEditDraft((p) => ({ ...p, title: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-white/25 text-xs text-white outline-none"
                      placeholder="Chapter title"
                    />
                    <input
                      type="text"
                      value={editDraft.author}
                      onChange={(e) => setEditDraft((p) => ({ ...p, author: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-white/25 text-xs text-white outline-none"
                      placeholder="Author & Roll No."
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={editDraft.department}
                        onChange={(e) => setEditDraft((p) => ({ ...p, department: e.target.value }))}
                        className="flex-1 px-2 py-1.5 rounded bg-slate-900 border border-white/25 text-xs text-white outline-none"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1.5 rounded bg-white/10 text-[11px]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => commitInlineEdit(ch)}
                        className="px-3 py-1.5 rounded text-white text-[11px] font-semibold"
                        style={{ backgroundColor: accentColor }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <div className="pt-0.5 text-slate-500 cursor-grab shrink-0" title="Drag to reorder">
                      <GripVertical className="w-4 h-4" />
                    </div>

                    <button
                      type="button"
                      onClick={() => !ch.hidden && onJumpToChapter(ch.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[10px] font-bold text-orange-300 tabular-nums">
                          CH {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[8.5px] font-bold text-white"
                          style={{ backgroundColor: deptColor }}
                        >
                          {ch.department || 'General'}
                        </span>
                        {ch.hidden && (
                          <span className="px-1.5 py-0.5 rounded text-[8.5px] bg-slate-700 text-slate-200">
                            Hidden
                          </span>
                        )}
                        {startPage && !ch.hidden && (
                          <span className="ml-auto text-[10px] font-semibold text-teal-300 tabular-nums">
                            p.{startPage}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-white leading-snug line-clamp-2">
                        {ch.title}
                      </div>
                      {ch.author && (
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">{ch.author}</div>
                      )}
                    </button>
                  </div>
                )}

                {!isEditing && (
                  <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => move(idx, idx - 1)}
                        className="p-1 rounded hover:bg-white/15 disabled:opacity-25"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sorted.length - 1}
                        onClick={() => move(idx, idx + 1)}
                        className="p-1 rounded hover:bg-white/15 disabled:opacity-25"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startInlineEdit(ch)}
                        className="p-1.5 rounded hover:bg-white/15 text-slate-300 hover:text-white"
                        title="Rename / edit details"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacingId(ch.id);
                          replaceInputRef.current?.click();
                        }}
                        className="p-1.5 rounded hover:bg-white/15 text-slate-300 hover:text-teal-300"
                        title="Replace document (.docx / .pdf)"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHidden(ch)}
                        className="p-1.5 rounded hover:bg-white/15 text-slate-300 hover:text-amber-300"
                        title={ch.hidden ? 'Show chapter in book' : 'Hide chapter (keep saved)'}
                      >
                        {ch.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteChapter(ch)}
                        className="p-1.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                        title="Delete chapter"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
