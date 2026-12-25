import React from 'react';

/**
 * Faithful vector recreation of the official Dr. RVR NRI Institute of Technology
 * emblem shown on Slide 1 of the uploaded college template.
 * If the user uploads an official logo image file, `customLogoSrc` replaces it cleanly.
 */
export function CollegeLogo({
  customLogoSrc,
  className = 'w-full h-auto',
  compact = false,
  transparent = false,
  textColor = '#111111',
}) {
  if (customLogoSrc) {
    return (
      <img
        src={customLogoSrc}
        alt="Dr. RVR NRI Institute of Technology Logo"
        className={`${className} object-contain`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 360 220"
      className={className}
      role="img"
      aria-label="Dr. RVR NRI Institute of Technology Emblem"
      xmlns="http://www.w3.org/2000/svg"
    >
      {!transparent && <rect x="0" y="0" width="360" height="220" fill="#ffffff" />}

      {/* Top label */}
      <text
        x="12"
        y="25"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="700"
        fontSize="20"
        fill={textColor}
        letterSpacing="0.2"
      >
        Dr. RVR
      </text>

      {/* Stylized orange wave 'N' mark matching Slide 1 */}
      <g fill="#f26500">
        <path d="M 102 18 C 128 18 148 34 182 34 L 182 64 C 145 64 126 48 102 48 Z" />
        <path d="M 12 42 C 58 24 94 56 128 74 C 148 84 166 84 182 82 L 182 114 C 160 116 138 112 116 98 C 82 78 52 54 12 72 Z" />
        <path d="M 12 86 C 52 70 84 96 116 116 C 138 130 160 132 182 130 L 182 152 C 154 156 128 150 102 134 C 72 116 44 98 12 116 Z" />
        <path d="M 12 128 C 32 118 52 120 72 132 L 72 152 L 12 152 Z" />
      </g>

      {/* Bold orange R and I */}
      <g fill="#f26500">
        <path d="M 196 34 H 274 C 299 34 313 48 313 69 C 313 86 303 98 287 103 L 315 152 H 278 L 254 108 H 231 V 152 H 196 Z M 231 61 V 83 H 265 C 274 83 279 79 279 72 C 279 65 274 61 265 61 Z" />
        <rect x="322" y="34" width="28" height="118" rx="1" />
      </g>

      {!compact && (
        <>
          <text
            x="180"
            y="174"
            textAnchor="middle"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="16.2"
            fill={textColor}
            letterSpacing="1.65"
          >
            INSTITUTE OF TECHNOLOGY
          </text>

          {/* Thin orange divider rule */}
          <line x1="12" y1="183" x2="348" y2="183" stroke="#f26500" strokeWidth="2.8" />

          {/* Deemed to be University row */}
          <text
            x="14"
            y="198"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="11"
            fill={textColor}
          >
            DEEMED
          </text>
          <text
            x="23"
            y="211"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="10.5"
            fill={textColor}
          >
            TO BE
          </text>
          <text
            x="78"
            y="211"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize="28.5"
            fill={textColor}
            letterSpacing="4.6"
          >
            UNIVERSITY
          </text>
        </>
      )}
    </svg>
  );
}
