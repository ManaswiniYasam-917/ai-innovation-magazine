import React from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Eraser,
  Highlighter,
  History,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  RotateCcw,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';

export function InlineEditToolbar({
  canUndo,
  canRedo,
  saveStatus,
  onUndo,
  onRedo,
  onExecCommand,
  onOpenHistory,
  onResetOriginal,
  onExitEdit,
}) {
  const exec = (cmd, val = null) => {
    try {
      document.execCommand(cmd, false, val);
    } catch {
      // ignore if no active selection
    }
    onExecCommand?.();
  };

  return (
    <div
      className="print-hide fixed top-3 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] bg-white/95 backdrop-blur-md border-2 border-[#F26522] rounded-full shadow-xl px-3 py-1.5 flex items-center gap-1 overflow-x-auto text-slate-800"
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        disabled={!canUndo}
        onClick={onUndo}
        className="p-1.5 rounded-full hover:bg-slate-100 disabled:opacity-30"
        title="Undo (Ctrl+Z)"
      >
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        className="p-1.5 rounded-full hover:bg-slate-100 disabled:opacity-30"
        title="Redo (Ctrl+Y)"
      >
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      <span className="w-[1px] h-4 bg-slate-200 mx-0.5" />

      <button type="button" onClick={() => exec('bold')} className="p-1.5 rounded-full hover:bg-slate-100" title="Bold">
        <Bold className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('italic')} className="p-1.5 rounded-full hover:bg-slate-100" title="Italic">
        <Italic className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('underline')} className="p-1.5 rounded-full hover:bg-slate-100" title="Underline">
        <Underline className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('strikeThrough')} className="p-1.5 rounded-full hover:bg-slate-100" title="Strikethrough">
        <Strikethrough className="w-3.5 h-3.5" />
      </button>

      <span className="w-[1px] h-4 bg-slate-200 mx-0.5" />

      <button type="button" onClick={() => exec('justifyLeft')} className="p-1.5 rounded-full hover:bg-slate-100" title="Align Left">
        <AlignLeft className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('justifyCenter')} className="p-1.5 rounded-full hover:bg-slate-100" title="Align Center">
        <AlignCenter className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('justifyRight')} className="p-1.5 rounded-full hover:bg-slate-100" title="Align Right">
        <AlignRight className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('justifyFull')} className="p-1.5 rounded-full hover:bg-slate-100" title="Justify">
        <AlignJustify className="w-3.5 h-3.5" />
      </button>

      <span className="w-[1px] h-4 bg-slate-200 mx-0.5" />

      <button type="button" onClick={() => exec('insertUnorderedList')} className="p-1.5 rounded-full hover:bg-slate-100" title="Bullet List">
        <List className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('insertOrderedList')} className="p-1.5 rounded-full hover:bg-slate-100" title="Numbered List">
        <ListOrdered className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => exec('hiliteColor', '#fef08a')}
        className="p-1.5 rounded-full hover:bg-slate-100"
        title="Highlight"
      >
        <Highlighter className="w-3.5 h-3.5" />
      </button>
      <input
        type="color"
        defaultValue="#0F172A"
        title="Text color"
        onChange={(e) => exec('foreColor', e.target.value)}
        className="w-5 h-5 rounded-full border border-slate-300 cursor-pointer p-0 bg-transparent"
      />
      <button
        type="button"
        onClick={() => {
          const url = window.prompt('Enter link URL:', 'https://');
          if (url) exec('createLink', url);
        }}
        className="p-1.5 rounded-full hover:bg-slate-100"
        title="Insert Link"
      >
        <Link2 className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => exec('removeFormat')} className="p-1.5 rounded-full hover:bg-slate-100" title="Clear Formatting">
        <Eraser className="w-3.5 h-3.5" />
      </button>

      <span className="w-[1px] h-4 bg-slate-200 mx-0.5" />

      <span className="px-2 text-[10px] font-semibold text-emerald-700 whitespace-nowrap">
        {saveStatus || 'Saved'}
      </span>

      <button
        type="button"
        onClick={onOpenHistory}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[10.5px] font-semibold whitespace-nowrap"
        title="Version history (last 30)"
      >
        <History className="w-3 h-3" />
        History
      </button>
      <button
        type="button"
        onClick={onResetOriginal}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10.5px] font-semibold whitespace-nowrap"
        title="Reset chapter to original import"
      >
        <RotateCcw className="w-3 h-3" />
        Reset
      </button>
      <button
        type="button"
        onClick={onExitEdit}
        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F26522] text-white text-[10.5px] font-bold whitespace-nowrap"
      >
        <Check className="w-3 h-3" />
        Done
      </button>
    </div>
  );
}
