import React, { useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  RotateCcw,
  Save,
  User,
} from 'lucide-react';
import { TYPO } from '../utils/paginator';
import { isLeadershipMemberFilled, wordCountOfMember } from '../data/leadership';

export function OrangeProfileSeparator({ accentColor = '#F26522' }) {
  return (
    <div className="my-2 flex items-center gap-2.5" aria-hidden="true">
      <div
        className="flex-1 h-[1.5px]"
        style={{
          background: `linear-gradient(to right, transparent, ${accentColor} 55%, ${accentColor})`,
        }}
      />
      <div
        className="w-2.5 h-2.5 rotate-45 shrink-0"
        style={{ backgroundColor: accentColor, boxShadow: `0 0 0 2px #fff, 0 0 0 3px ${accentColor}40` }}
      />
      <div
        className="flex-1 h-[1.5px]"
        style={{
          background: `linear-gradient(to left, transparent, ${accentColor} 55%, ${accentColor})`,
        }}
      />
    </div>
  );
}

function LeadershipProfileCard({
  member,
  compact = false,
  accentColor = '#F26522',
  editMode = false,
  canMoveUp = false,
  canMoveDown = false,
  onUpdateMember,
  onMoveMember,
  onPickPhoto,
}) {
  const fileRef = useRef(null);
  const filled = isLeadershipMemberFilled(member);
  const wc = wordCountOfMember(member);

  const photoW = compact ? 74 : 108;

  const formatTextFromSections = () => {
    if (member.text && member.text.trim()) return member.text;
    if (!Array.isArray(member.sections) || member.sections.length === 0) return '';
    return member.sections
      .map((s) => {
        const lines = [];
        if (s.heading) lines.push(`${s.heading}:`);
        if (s.body) lines.push(s.body);
        if (Array.isArray(s.bullets)) s.bullets.forEach((b) => lines.push(`• ${b}`));
        return lines.join('\n');
      })
      .join('\n\n');
  };

  if (editMode) {
    return (
      <div
        className={`relative rounded-lg p-2.5 transition-all ${
          filled
            ? 'border border-slate-200 bg-white/95 shadow-xs'
            : 'border-2 border-dashed border-orange-300 bg-orange-50/35'
        } ${member.visible === false ? 'opacity-55' : ''}`}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPickPhoto?.(member, f);
            e.target.value = '';
          }}
        />

        {/* Card top edit controls */}
        <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-slate-200/70">
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            {member.role?.toUpperCase()} · {wc} words (rec. 40–70)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={() => onMoveMember?.(member.id, -1)}
              className="p-0.5 rounded hover:bg-slate-200 disabled:opacity-30"
              title="Move up"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={() => onMoveMember?.(member.id, 1)}
              className="p-0.5 rounded hover:bg-slate-200 disabled:opacity-30"
              title="Move down"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateMember?.({ ...member, visible: member.visible === false })}
              className="p-0.5 rounded hover:bg-slate-200 text-slate-600"
              title={member.visible === false ? 'Show card' : 'Hide card'}
            >
              {member.visible === false ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-3">
          {/* Portrait 3:4 photo upload */}
          <div className="shrink-0 flex flex-col items-center gap-1" style={{ width: photoW }}>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative w-full aspect-[3/4] rounded-md border border-slate-300 bg-slate-100 overflow-hidden flex items-center justify-center"
              title="Upload & crop 3:4 portrait"
            >
              {member.photo ? (
                <img
                  src={member.photo}
                  alt={member.name || member.designation}
                  className="w-full h-full object-cover"
                  style={{ objectPosition: `${member.focalX ?? 50}% ${member.focalY ?? 25}%` }}
                />
              ) : (
                <User className="w-7 h-7 text-slate-400" />
              )}
              <span className="absolute inset-0 bg-slate-900/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[9px] font-bold gap-1">
                <ImagePlus className="w-3 h-3" />
                Photo
              </span>
            </button>
          </div>

          {/* Editable fields */}
          <div className="flex-1 min-w-0 space-y-1">
            <input
              type="text"
              value={member.designation || ''}
              onChange={(e) => onUpdateMember?.({ ...member, designation: e.target.value })}
              placeholder="Designation (e.g. PRINCIPAL)"
              className="w-full px-1.5 py-0.5 rounded border border-slate-200 text-[9.5px] font-bold uppercase tracking-[0.14em] outline-none focus:border-[#F26522]"
              style={{ color: accentColor }}
            />
            <input
              type="text"
              value={member.name || ''}
              onChange={(e) => onUpdateMember?.({ ...member, name: e.target.value })}
              placeholder="Add name"
              className="w-full px-1.5 py-0.5 rounded border border-slate-200 text-[13.5px] font-bold outline-none focus:border-[#F26522]"
              style={{ fontFamily: TYPO.headingFont, color: '#0F172A' }}
            />
            <input
              type="text"
              value={member.qualification || ''}
              onChange={(e) => onUpdateMember?.({ ...member, qualification: e.target.value })}
              placeholder="Qualification / Institution line (optional)"
              className="w-full px-1.5 py-0.5 rounded border border-slate-200 text-[9.5px] text-slate-600 outline-none focus:border-[#F26522]"
            />
            <textarea
              rows={compact ? 2 : 4}
              value={formatTextFromSections()}
              onChange={(e) =>
                onUpdateMember?.({
                  ...member,
                  text: e.target.value,
                  sections: [],
                })
              }
              placeholder="Add a short message or biography (40 to 70 words)"
              className="w-full px-1.5 py-1 rounded border border-slate-200 text-[10px] leading-snug text-slate-700 outline-none focus:border-[#F26522]"
            />
          </div>
        </div>
      </div>
    );
  }

  // READING VIEW & PDF: Clean horizontal executive profile (Photo extreme left, structured info right)
  const hasStructured = Array.isArray(member.sections) && member.sections.length > 0 && !member.text?.trim();

  return (
    <div className="flex items-start gap-3.5">
      {/* Compact 3:4 portrait on extreme left */}
      <div
        className="shrink-0 bg-white p-[3px] border border-slate-200 shadow-sm"
        style={{ width: photoW, borderRadius: 8 }}
      >
        <div className="w-full aspect-[3/4] overflow-hidden bg-slate-100" style={{ borderRadius: 6 }}>
          {member.photo ? (
            <img
              src={member.photo}
              alt={member.name || member.designation}
              className="w-full h-full object-cover block"
              style={{ objectPosition: `${member.focalX ?? 50}% ${member.focalY ?? 25}%` }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400">
              <User className="w-7 h-7" />
            </div>
          )}
        </div>
      </div>

      {/* Designation as prominent heading + Name + Structured info */}
      <div className="flex-1 min-w-0">
        <div
          className="font-bold uppercase tracking-[0.16em]"
          style={{ fontSize: compact ? 9.5 : 10.5, color: accentColor, fontFamily: TYPO.bodyFont }}
        >
          {member.designation}
        </div>
        <h3
          className="font-bold leading-tight mt-0.5"
          style={{
            fontFamily: TYPO.headingFont,
            fontSize: compact ? 17.5 : 22,
            color: '#0F172A',
            margin: '2px 0 0 0',
          }}
        >
          {member.name}
        </h3>
        <div className="text-[9.5px] font-semibold text-slate-500 mt-0.5">
          {member.qualification || 'Dr. RVR NRI Institute of Technology'}
        </div>
        <div className="my-1.5 h-[1px] w-12" style={{ backgroundColor: accentColor }} />

        {hasStructured ? (
          <div className="space-y-1.5">
            {member.sections.map((sec, si) => (
              <div key={si}>
                {sec.heading && (
                  <div
                    className="font-bold text-[#0F172A]"
                    style={{
                      fontFamily: TYPO.headingFont,
                      fontSize: compact ? 10.5 : 11.5,
                      lineHeight: 1.25,
                    }}
                  >
                    {sec.heading}
                  </div>
                )}
                {sec.body && (
                  <p
                    className="text-slate-700 m-0"
                    style={{
                      fontFamily: TYPO.bodyFont,
                      fontSize: compact ? 9.8 : 10.6,
                      lineHeight: 1.42,
                      textAlign: 'justify',
                    }}
                  >
                    {sec.body}
                  </p>
                )}
                {Array.isArray(sec.bullets) && (
                  <ul className="m-0 pl-3.5 space-y-0.5 list-disc">
                    {sec.bullets.map((b, bi) => {
                      const colonIdx = b.indexOf(':');
                      const lead = colonIdx > 0 && colonIdx < 36 ? b.slice(0, colonIdx + 1) : '';
                      const rest = lead ? b.slice(colonIdx + 1) : b;
                      return (
                        <li
                          key={bi}
                          className="text-slate-700"
                          style={{
                            fontFamily: TYPO.bodyFont,
                            fontSize: compact ? 9.6 : 10.3,
                            lineHeight: 1.38,
                          }}
                        >
                          {lead && <strong className="text-[#0F172A]">{lead}</strong>}
                          {rest}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p
            className="text-slate-700 whitespace-pre-line m-0"
            style={{
              fontFamily: TYPO.bodyFont,
              fontSize: compact ? 10 : 10.8,
              lineHeight: 1.46,
              textAlign: 'justify',
            }}
          >
            {member.text}
          </p>
        )}

        {member.quote && (
          <p className="mt-1.5 italic text-[9.5px] text-teal-800 font-medium">
            &ldquo;{member.quote}&rdquo;
          </p>
        )}
      </div>
    </div>
  );
}

export function LeadershipPageContent({
  pageNum = 1,
  kicker,
  title,
  members = [],
  accentColor = '#F26522',
  editMode = false,
  onChangeTitle,
  onUpdateMember,
  onMoveMember,
  onPickPhoto,
  onSaveAsDefault,
  onUseDefault,
  savedDefaultToast = false,
}) {
  const ordered = [...members].sort((a, b) => (a.order || 0) - (b.order || 0));
  const visibleList = editMode
    ? ordered
    : ordered.filter((m) => m.visible !== false && isLeadershipMemberFilled(m));

  const isCompact = pageNum === 2 || visibleList.length >= 3;

  return (
    <div className="h-full flex flex-col justify-between">
      {/* Page Heading */}
      <div className="shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div
              className="font-bold uppercase tracking-[0.22em]"
              style={{ fontSize: 9.5, color: accentColor, fontFamily: TYPO.bodyFont }}
            >
              {kicker}
            </div>
            {editMode ? (
              <input
                type="text"
                value={title || ''}
                onChange={(e) => onChangeTitle?.(e.target.value)}
                className="mt-0.5 font-bold text-[26px] leading-tight bg-transparent border-b border-dashed border-orange-300 outline-none w-full"
                style={{ fontFamily: TYPO.headingFont, color: '#0F172A' }}
              />
            ) : (
              <h2
                className="mt-0.5 font-bold leading-tight"
                style={{ fontFamily: TYPO.headingFont, fontSize: 26, color: '#0F172A', margin: '2px 0 0 0' }}
              >
                {title}
              </h2>
            )}
            <div className="mt-1.5 mb-2.5 h-[3px] w-14" style={{ backgroundColor: accentColor }} />
          </div>

          {editMode && pageNum === 1 && (
            <div className="shrink-0 flex items-center gap-1 pt-1">
              <button
                type="button"
                onClick={onSaveAsDefault}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white text-[9px] font-bold hover:opacity-90"
                title="Save these leadership profiles as default for all issues"
              >
                {savedDefaultToast ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Save className="w-2.5 h-2.5" />}
                Save Default
              </button>
              <button
                type="button"
                onClick={onUseDefault}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[9px] font-bold hover:bg-slate-50"
                title="Load saved default leadership"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                Use Default
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Profiles Stack (fills remaining page cleanly with unique orange diamond separators) */}
      <div className="flex-1 flex flex-col justify-evenly min-h-0">
        {visibleList.length === 0 ? (
          <div className="my-auto rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: accentColor }}>
              {kicker}
            </div>
            <p className="mt-1.5 text-xs text-slate-600 max-w-[340px] mx-auto">
              Dr. RVR NRI Institute of Technology — Switch to <strong>Edit Mode (E)</strong> to add Principal, Registrar, and Head of the Department profiles.
            </p>
          </div>
        ) : (
          visibleList.map((member, idx) => (
            <React.Fragment key={member.id}>
              {idx > 0 && <OrangeProfileSeparator accentColor={accentColor} />}
              <LeadershipProfileCard
                member={member}
                compact={isCompact}
                accentColor={accentColor}
                editMode={editMode}
                canMoveUp={idx > 0}
                canMoveDown={idx < visibleList.length - 1}
                onUpdateMember={onUpdateMember}
                onMoveMember={onMoveMember}
                onPickPhoto={onPickPhoto}
              />
            </React.Fragment>
          ))
        )}
      </div>
    </div>
  );
}
