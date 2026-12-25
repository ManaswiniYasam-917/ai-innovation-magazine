import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';

/**
 * Full-screen interactive Figure / Diagram Lightbox:
 *  - Dark translucent backdrop
 *  - Mouse-wheel zoom & pinch zoom up to 400%
 *  - Click-and-drag panning when zoomed in
 *  - X button + Escape key to close
 *  - Centered numbered caption below the image
 */
export function FigureLightbox({ figure, onClose }) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const pinchDistRef = useRef(null);
  const pinchStartScaleRef = useRef(1);

  const clampScale = (s) => Math.min(4, Math.max(0.75, Number(s.toFixed(2))));

  const handleReset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    handleReset();
  }, [figure?.src, handleReset]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setScale((s) => clampScale(s + 0.35));
      } else if (e.key === '-') {
        setScale((s) => {
          const next = clampScale(s - 0.35);
          if (next <= 1) setOffset({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, handleReset]);

  const handleWheel = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setScale((prev) => {
      const next = clampScale(prev + delta);
      if (next <= 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0 || scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    setOffset({
      x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => setIsDragging(false);

  const handleTouchMove = (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const [a, b] = e.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinchDistRef.current == null) {
        pinchDistRef.current = dist;
        pinchStartScaleRef.current = scale;
      } else {
        setScale(clampScale(pinchStartScaleRef.current * (dist / pinchDistRef.current)));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  if (!figure?.src) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-slate-950/92 backdrop-blur-md text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label={figure.caption || figure.alt || 'Expanded diagram view'}
      onClick={onClose}
      onWheel={handleWheel}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Top Controls */}
      <div
        className="shrink-0 h-14 px-4 sm:px-6 flex items-center justify-between border-b border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs sm:text-sm font-semibold text-white truncate max-w-[60%]">
          {figure.caption || figure.alt || 'Figure Preview'}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setScale((s) => {
                const next = clampScale(s - 0.35);
                if (next <= 1) setOffset({ x: 0, y: 0 });
                return next;
              });
            }}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Zoom out (-)"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="w-12 text-center text-xs font-bold tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => clampScale(s + 0.35))}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Zoom in (+)"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Reset zoom (0)"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-white/15 mx-1" />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Centered Zoomable Image Stage */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8 overflow-hidden"
        style={{ cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in' }}
        onClick={(e) => {
          e.stopPropagation();
          if (scale === 1 && !isDragging) setScale(2);
        }}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="rounded-lg bg-white p-3 sm:p-4 shadow-2xl max-w-full max-h-full flex items-center justify-center"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 160ms ease-out',
          }}
          onPointerDown={handlePointerDown}
        >
          <img
            src={figure.src}
            alt={figure.alt || figure.caption || 'Expanded figure'}
            draggable={false}
            style={{
              maxWidth: '90vw',
              maxHeight: '76vh',
              width: 'auto',
              height: 'auto',
              objectFit: 'contain',
              imageRendering: 'auto',
            }}
          />
        </div>
      </div>

      {/* Caption Bar */}
      <div
        className="shrink-0 py-3 px-6 text-center border-t border-white/10 bg-slate-950/60"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-xs sm:text-sm font-medium text-slate-200">
          {figure.caption || figure.alt}
        </p>
        <p className="text-[10.5px] text-slate-400 mt-0.5">
          Scroll wheel or pinch to zoom up to 400% · Drag to pan · Press Esc to close
        </p>
      </div>
    </div>
  );
}
