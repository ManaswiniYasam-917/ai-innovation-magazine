import React from 'react';
import { CollegeHeaderBanner } from './CollegeHeaderBanner';
import { DEFAULT_STATIC_COVER } from '../data/magazines';

/**
 * Clean static Magazine Cover panel:
 *  - Official Dr. RVR NRI Institute of Technology header block at top (solid white)
 *  - Clean full-bleed static cover image below (ZERO overlay text, badges, chips, or tiles)
 */
export function MagazineCover({ customLogoSrc, coverSrc = DEFAULT_STATIC_COVER, fill = true }) {
  return (
    <div
      className={`w-full ${fill ? 'h-full min-h-[380px]' : 'aspect-[4/3]'} bg-white flex flex-col overflow-hidden select-none`}
      role="img"
      aria-label="Dr. RVR NRI Institute of Technology Magazine Cover"
    >
      {/* Fixed official college header block at the top */}
      <div className="shrink-0 w-full bg-white border-b border-black">
        <CollegeHeaderBanner customLogoSrc={customLogoSrc} cover />
      </div>

      {/* Clean full-bleed static cover image underneath — ZERO overlays */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#0f172a]">
        <img
          src={coverSrc || DEFAULT_STATIC_COVER}
          alt="AI Innovation static cover"
          draggable={false}
          className="w-full h-full object-cover object-center block"
        />
      </div>
    </div>
  );
}
