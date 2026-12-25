import React, { useEffect, useRef, useState } from 'react';
import { Check, FlipHorizontal2, RotateCw, X } from 'lucide-react';

const ASPECT_PRESETS = [
  { label: 'Free', ratio: null },
  { label: '16:9', ratio: 16 / 9 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '1:1', ratio: 1 },
  { label: '3:4', ratio: 3 / 4 },
];

export function FigureCropModal({
  src,
  initialAspect = null,
  title = 'Crop & Adjust Image',
  onClose,
  onApply,
}) {
  const [aspect, setAspect] = useState(initialAspect);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [cropZoom, setCropZoom] = useState(1);
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(50);
  const imgRef = useRef(null);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
    };
    img.src = src;
  }, [src]);

  const handleDrag = (e) => {
    if (e.buttons !== 1 && e.type === 'pointermove') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
    setFocalX(x);
    setFocalY(y);
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) {
      onApply?.(src);
      return;
    }

    const rotated = rotateDeg % 180 !== 0;
    const srcW = rotated ? img.naturalHeight : img.naturalWidth;
    const srcH = rotated ? img.naturalWidth : img.naturalHeight;

    let targetW = srcW;
    let targetH = srcH;
    if (aspect) {
      if (srcW / srcH > aspect) {
        targetW = Math.round(srcH * aspect);
      } else {
        targetH = Math.round(srcW / aspect);
      }
    }

    targetW = Math.max(80, Math.round(targetW / cropZoom));
    targetH = Math.max(80, Math.round(targetH / cropZoom));

    const maxOut = 2000;
    const scale = Math.min(1, maxOut / Math.max(targetW, targetH));
    const outW = Math.round(targetW * scale);
    const outH = Math.round(targetH * scale);

    // Draw rotated/flipped full image onto intermediate canvas
    const temp = document.createElement('canvas');
    temp.width = srcW;
    temp.height = srcH;
    const tctx = temp.getContext('2d');
    tctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
    tctx.translate(srcW / 2, srcH / 2);
    tctx.rotate((rotateDeg * Math.PI) / 180);
    if (flipH) tctx.scale(-1, 1);
    tctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

    const sx = Math.max(0, Math.min(srcW - targetW, Math.round(((srcW - targetW) * focalX) / 100)));
    const sy = Math.max(0, Math.min(srcH - targetH, Math.round(((srcH - targetH) * focalY) / 100)));

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d');
    octx.drawImage(temp, sx, sy, targetW, targetH, 0, 0, outW, outH);

    const result = out.toDataURL('image/png');
    onApply?.(result, { focalX, focalY });
  };

  return (
    <div
      className="fixed inset-0 z-[98] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h3 className="font-bold text-sm">{title}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div
            onPointerDown={handleDrag}
            onPointerMove={handleDrag}
            title="Drag to pan crop region"
            className="mx-auto w-full max-h-[280px] bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center cursor-crosshair border border-slate-300"
            style={{ aspectRatio: aspect || '16 / 10' }}
          >
            <img
              src={src}
              alt="Crop preview"
              draggable={false}
              className="w-full h-full object-cover"
              style={{
                objectPosition: `${focalX}% ${focalY}%`,
                transform: `rotate(${rotateDeg}deg) scaleX(${flipH ? -1 : 1}) scale(${cropZoom})`,
                filter: `brightness(${brightness}%) contrast(${contrast}%)`,
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {ASPECT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setAspect(p.ratio)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                    aspect === p.ratio
                      ? 'bg-[#F26522] border-[#F26522] text-white'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRotateDeg((d) => (d + 90) % 360)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-semibold hover:bg-slate-50"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Rotate
              </button>
              <button
                type="button"
                onClick={() => setFlipH((f) => !f)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-semibold hover:bg-slate-50"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Flip
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-[11px] font-semibold text-slate-600">
            <label>
              Zoom ({cropZoom.toFixed(1)}x)
              <input
                type="range"
                min="1"
                max="2.5"
                step="0.1"
                value={cropZoom}
                onChange={(e) => setCropZoom(Number(e.target.value))}
                className="w-full accent-[#F26522]"
              />
            </label>
            <label>
              Brightness ({brightness}%)
              <input
                type="range"
                min="70"
                max="140"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-[#F26522]"
              />
            </label>
            <label>
              Contrast ({contrast}%)
              <input
                type="range"
                min="75"
                max="150"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-[#F26522]"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#F26522] text-white text-xs font-semibold shadow-sm"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Image
          </button>
        </div>
      </div>
    </div>
  );
}
