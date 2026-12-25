import React from 'react';
import { History, RotateCcw, X } from 'lucide-react';

export function ChapterHistoryModal({ chapter, onRestoreVersion, onResetOriginal, onClose }) {
  const versions = Array.isArray(chapter?.versions) ? chapter.versions : [];

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#F26522]" />
            <h3 className="font-bold text-sm">Version History — {chapter?.title}</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {chapter?.originalSnapshot && (
            <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#1F2A44]">Original Imported Document</div>
                <div className="text-[10px] text-slate-500">
                  Source: {chapter.sourceFileName || 'Imported file'}
                </div>
              </div>
              <button
                type="button"
                onClick={onResetOriginal}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F26522] text-white text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore Original
              </button>
            </div>
          )}

          {versions.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No saved edit snapshots yet. Edits autosave every 2 seconds.
            </div>
          ) : (
            versions.map((v, idx) => (
              <div
                key={v.id || idx}
                className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3 hover:border-slate-300"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800">
                    {new Date(v.savedAt).toLocaleString()}
                  </div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    {v.summary || `${v.blocks?.length || 0} blocks · ${v.title || ''}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRestoreVersion(v)}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#1F2A44] hover:text-white text-xs font-semibold transition-colors"
                >
                  Restore
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
