import React, { useRef } from 'react';
import { BookOpen, ImagePlus, Pencil, Trash2, FileText, Sparkles } from 'lucide-react';

export function ProjectCard({ project, onOpen, onEdit, onDelete, onUploadLogo }) {
  const logoInputRef = useRef(null);
  const isTemplate = Boolean(project.isTemplateGuide);
  const displayImg = project.coverLogo || project.thumbnail;

  return (
    <article className="group flex flex-col rounded-xl bg-white border border-slate-200/85 shadow-card hover:shadow-lg hover:border-indigo-200 transition-all duration-200 overflow-hidden">
      {/* Clickable thumbnail / logo (consistent 16:10 aspect ratio, object-contain so whole image is clearly visible) */}
      <button
        type="button"
        onClick={() => onOpen(project)}
        className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-white via-slate-50/90 to-indigo-50/40 p-2.5 flex items-center justify-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 border-b border-slate-100"
        title={`Open ${project.title} flipbook`}
      >
        {displayImg ? (
          <img
            src={displayImg}
            alt={project.title}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center rounded-lg bg-[radial-gradient(circle_at_30%_20%,rgba(224,238,255,0.85),rgba(241,237,255,0.7))]">
            <div className="w-10 h-10 rounded-xl bg-white/90 border border-indigo-100 flex items-center justify-center text-indigo-500 shadow-sm mb-2">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-medium text-slate-600 line-clamp-2 max-w-[85%]">
              {project.title}
            </span>
          </div>
        )}

        {/* Top badge */}
        <div className="absolute top-2 left-2 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide backdrop-blur-md border ${
              isTemplate
                ? 'bg-white/92 text-indigo-700 border-indigo-200/80'
                : 'bg-white/92 text-emerald-700 border-emerald-200/80'
            }`}
          >
            {isTemplate ? <Sparkles className="w-2.5 h-2.5" /> : <FileText className="w-2.5 h-2.5" />}
            {project.category || (isTemplate ? 'Template' : 'Project')}
          </span>
        </div>

        {/* Subtle hover overlay */}
        <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-indigo-950/15 transition-colors duration-300 flex items-center justify-center">
          <span className="opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 text-indigo-700 text-xs font-semibold shadow-md">
            <BookOpen className="w-3.5 h-3.5" />
            Open Flipbook
          </span>
        </div>
      </button>

      {/* Card Content */}
      <div className="flex-1 flex flex-col p-3.5">
        <button
          type="button"
          onClick={() => onOpen(project)}
          className="text-left focus:outline-none"
        >
          <h3 className="font-heading text-[13.5px] font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-indigo-700 transition-colors">
            {project.title}
          </h3>
        </button>

        <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600 line-clamp-3 flex-1">
          {project.summary}
        </p>

        {/* Actions Footer */}
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(project)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white text-[11px] font-semibold transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Open Book
          </button>

          {!isTemplate && (
            <div className="flex items-center gap-1">
              {onUploadLogo && (
                <>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadLogo(project, f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      logoInputRef.current?.click();
                    }}
                    title={displayImg ? 'Change project logo image' : 'Add project logo image'}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold text-indigo-600 bg-indigo-50/70 hover:bg-indigo-100 transition-colors"
                  >
                    <ImagePlus className="w-3 h-3" />
                    Logo
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.(project);
                }}
                title="Edit project"
                className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.(project);
                }}
                title="Remove project"
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isTemplate && (
            <span className="text-[10px] font-medium text-slate-400">10-Page Format</span>
          )}
        </div>
      </div>
    </article>
  );
}
