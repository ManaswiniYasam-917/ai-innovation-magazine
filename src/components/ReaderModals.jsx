import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Keyboard, Printer, Share2, X } from 'lucide-react';
import { generateQrDataUrl } from '../utils/qr';

export function ShareModal({ project, onClose }) {
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  useEffect(() => {
    generateQrDataUrl(shareUrl, { width: 260 }).then(setQrUrl);
  }, [shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: '#1F2A44' }}>
            <Share2 className="w-4 h-4" style={{ color: '#F26522' }} />
            Share Digital Magazine
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center">
          <p className="text-xs font-semibold text-slate-700 line-clamp-2 mb-3">{project.title}</p>
          <div className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2.5 flex items-center justify-center shadow-sm">
            {qrUrl ? (
              <img src={qrUrl} alt="QR code to open magazine" className="w-full h-full object-contain" />
            ) : (
              <span className="text-xs text-slate-400">Generating QR…</span>
            )}
          </div>
          <p className="mt-2 text-[11px] font-medium" style={{ color: '#0E7C7B' }}>
            Scan to open on phone or tablet
          </p>

          <div className="mt-4 w-full flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold transition-colors"
              style={{ backgroundColor: copied ? '#0E7C7B' : '#1F2A44' }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PdfExportModal({ project, totalPages, onExport, onClose }) {
  const [layout, setLayout] = useState('single'); // 'single' | 'two-up'

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: '#1F2A44' }}>
            <Download className="w-4 h-4" style={{ color: '#F26522' }} />
            Export High-Quality PDF
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Exports all <strong>{totalPages} pages</strong> with embedded vector fonts, full-resolution diagrams, the college header, and no UI controls. Choose &ldquo;Save as PDF&rdquo; in the print dialog.
          </p>

          <div className="grid grid-cols-2 gap-3">
            {[
              {
                id: 'single',
                title: 'Single Page (A4)',
                desc: 'One full crisp page per sheet — ideal for reading & archiving.',
              },
              {
                id: 'two-up',
                title: '2-Up Spread (A4 Landscape)',
                desc: 'Side-by-side magazine spreads — ideal for presentations & print.',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayout(opt.id)}
                className={`text-left p-3 rounded-xl border-2 transition-colors ${
                  layout === opt.id
                    ? 'border-[#F26522] bg-orange-50/50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="text-xs font-bold" style={{ color: '#1F2A44' }}>
                  {opt.title}
                </div>
                <div className="mt-1 text-[10.5px] text-slate-500 leading-snug">{opt.desc}</div>
              </button>
            ))}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onExport(layout)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold shadow-sm"
              style={{ backgroundColor: '#F26522' }}
            >
              <Printer className="w-3.5 h-3.5" />
              Prepare PDF / Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShortcutsModal({ onClose }) {
  const shortcuts = [
    ['← / →', 'Previous / Next page spread'],
    ['F', 'Toggle Fullscreen mode'],
    ['P', 'Toggle Presentation mode (hides all controls)'],
    ['G', 'Go to a specific page number'],
    ['S', 'Open Share & QR code popup'],
    ['?', 'Show / hide keyboard shortcuts'],
    ['Esc', 'Close lightbox / modal / presentation / reader'],
  ];

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-slate-900 text-white shadow-2xl border border-white/15 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Keyboard className="w-4 h-4 text-orange-400" />
            Keyboard Shortcuts
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2">
          {shortcuts.map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0">
              <span className="text-xs text-slate-300">{desc}</span>
              <kbd className="px-2 py-0.5 rounded bg-white/10 border border-white/20 text-[11px] font-bold text-white shrink-0 font-mono">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GoToPageModal({ totalPages, currentPage, onGo, onClose }) {
  const [val, setVal] = useState(String(currentPage + 1));

  const submit = (e) => {
    e.preventDefault();
    const num = parseInt(val, 10);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(1, Math.min(totalPages, num));
      onGo(clamped - 1);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-5"
      >
        <div className="font-bold text-sm mb-2" style={{ color: '#1F2A44' }}>
          Go to Page (1–{totalPages})
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={totalPages}
            autoFocus
            value={val}
            onChange={(e) => setVal(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 focus:border-[#F26522] outline-none text-sm font-semibold tabular-nums"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-white text-xs font-semibold"
            style={{ backgroundColor: '#F26522' }}
          >
            Jump
          </button>
        </div>
      </form>
    </div>
  );
}
