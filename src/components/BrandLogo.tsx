interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
}

/** The Vaulty mark (same as public/vaulty-logo.svg): violet tile, white stem, two tinted sheets. */
export function BrandLogo({ size = 28, showWordmark = true }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="v-tile" x1="20" y1="4" x2="108" y2="124" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#3B0F7A" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#v-tile)" />
        <g transform="translate(12.8 12.8) scale(0.8)">
          <polygon points="14,20 44,20 74,84 48,108" fill="#FFFFFF" />
          <polygon points="73,20 105,20 69,100 48,108" fill="#DDD6FE" />
          <polygon points="81,28 114,28 79,108 48,108" fill="#C4B5FD" />
        </g>
      </svg>
      {showWordmark && (
        <span className="text-[17px] font-bold tracking-[-0.03em] text-[#1E1B4B]">
          Vaulty
        </span>
      )}
    </div>
  );
}
