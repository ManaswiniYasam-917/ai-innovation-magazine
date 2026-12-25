import React from 'react';
import { COLLEGE_INFO } from '../data/college';
import { CollegeLogo } from './CollegeLogo';

/**
 * Signature orange line with a gentle wave curve matching the college emblem.
 * Use position="top" under the header and position="bottom" flush at the page bottom.
 */
export function OrangeTemplateCurve({ cover = false, compact = false, position = 'top' }) {
  const h = cover ? '12px' : compact ? '11px' : '12px';
  const isBottom = position === 'bottom';
  return (
    <svg
      viewBox="0 0 1200 18"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="w-full block shrink-0 thankyou-bg-exact"
      style={{
        height: h,
        marginTop: 0,
        transform: isBottom ? 'scaleY(-1)' : undefined,
      }}
    >
      <path
        d="M0 2 H340 C470 2 560 11 720 11 C880 11 970 2 1200 2 V9 C970 9 880 18 720 18 C560 18 470 9 340 9 H0 Z"
        fill="#F26522"
      />
      <path d="M0 0 H1200 V1.5 H0 Z" fill="#F26522" opacity="0.38" />
    </svg>
  );
}

/**
 * Transparent college header drawn directly over a cover image (Front Cover, Back Cover, Home Left Panel).
 * Zero white strip, zero border, zero orange wave line — crisp SVG + live HTML text with subtle top gradient.
 */
export function OverlayCollegeHeader({ customLogoSrc }) {
  return (
    <div
      className="pointer-events-none absolute top-0 inset-x-0 z-20"
      style={{
        height: '22%',
        minHeight: '108px',
        background: 'linear-gradient(to bottom, rgba(10, 20, 40, 0.55) 0%, transparent 100%)',
        containerType: 'inline-size',
      }}
    >
      <div
        className="w-full grid grid-cols-[27%_73%] items-center px-[2.4cqw] pt-[1.6cqw] gap-[1.8cqw]"
        style={{
          fontFamily: "Cambria, Georgia, 'Times New Roman', serif",
          textShadow: '0 1px 6px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div className="flex items-center justify-center">
          <CollegeLogo
            customLogoSrc={customLogoSrc}
            transparent
            textColor="#FFFFFF"
            className="w-full max-h-[10.5cqw]"
          />
        </div>
        <div className="flex flex-col justify-center text-white">
          <div className="font-bold tracking-tight leading-tight text-[2.75cqw] text-white">
            {COLLEGE_INFO.name}
          </div>
          <div className="leading-tight text-[1.55cqw] mt-[0.25cqw] text-white/95">
            {COLLEGE_INFO.status}
          </div>
          <div className="leading-tight text-[1.55cqw] text-white/95">
            {COLLEGE_INFO.addressLine1}
          </div>
          <div className="leading-tight text-[1.55cqw] text-white/95">
            {COLLEGE_INFO.addressLine2}
          </div>
          <div className="leading-tight flex flex-wrap items-center justify-between gap-x-2 text-[1.45cqw] mt-[0.3cqw] text-white/95">
            <span>
              T : {COLLEGE_INFO.phone}, E: {COLLEGE_INFO.email}
            </span>
            <a
              href={COLLEGE_INFO.websiteUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-auto text-sky-200 underline hover:text-white"
            >
              {COLLEGE_INFO.website}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Clean borderless institutional header for inner white pages (transparent SVG logo, no black box border).
 */
export function CollegeHeaderBanner({ customLogoSrc, compact = false, cover = false }) {
  return (
    <div className="w-full bg-transparent">
      <div
        className="w-full grid grid-cols-[27%_73%] items-center overflow-hidden border-b border-slate-200/80"
        style={cover ? { containerType: 'inline-size' } : undefined}
      >
        <div
          className={`flex items-center justify-center ${
            cover ? 'p-[0.8cqw]' : compact ? 'px-3 py-1' : 'p-2'
          }`}
        >
          <CollegeLogo
            customLogoSrc={customLogoSrc}
            transparent
            textColor="#1F2A44"
            className={`w-full ${cover ? 'max-h-[9.2cqw]' : compact ? 'max-h-[56px]' : 'max-h-[76px]'}`}
          />
        </div>
        <div
          className={`flex flex-col justify-center ${
            cover ? 'px-[1.5cqw] py-[0.55cqw]' : compact ? 'px-3 py-1' : 'px-3 py-1.5'
          }`}
          style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}
        >
          <div
            className={`font-bold tracking-tight text-college-red leading-tight ${
              cover
                ? 'text-[2.45cqw]'
                : compact
                ? 'text-[11.5px] sm:text-[12.5px]'
                : 'text-[13.5px] sm:text-[15px]'
            }`}
          >
            {COLLEGE_INFO.name}
          </div>
          <div
            className={`text-slate-800 leading-tight ${
              cover ? 'text-[1.4cqw] mt-[0.15cqw]' : compact ? 'text-[8px]' : 'text-[9.5px] mt-0.5'
            }`}
          >
            {COLLEGE_INFO.status}
          </div>
          <div
            className={`text-slate-800 leading-tight ${
              cover ? 'text-[1.4cqw]' : compact ? 'text-[8px]' : 'text-[9.5px]'
            }`}
          >
            {COLLEGE_INFO.addressLine1}
          </div>
          <div
            className={`text-slate-800 leading-tight ${
              cover ? 'text-[1.4cqw]' : compact ? 'text-[8px]' : 'text-[9.5px]'
            }`}
          >
            {COLLEGE_INFO.addressLine2}
          </div>
          <div
            className={`text-slate-800 leading-tight flex flex-wrap items-center justify-between gap-x-2 ${
              cover ? 'text-[1.35cqw] mt-[0.2cqw]' : compact ? 'text-[7.8px] mt-[1px]' : 'text-[9px] mt-0.5'
            }`}
          >
            <span>
              T : {COLLEGE_INFO.phone}, E: {COLLEGE_INFO.email}
            </span>
            <a
              href={COLLEGE_INFO.websiteUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-college-link underline hover:text-blue-800"
            >
              {COLLEGE_INFO.website}
            </a>
          </div>
        </div>
      </div>

      {/* Signature orange line with a gentle wave curve matching the college emblem */}
      <OrangeTemplateCurve cover={cover} compact={compact} position="top" />
    </div>
  );
}
