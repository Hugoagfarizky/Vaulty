interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
}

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
          <linearGradient id="v-left" x1="16" y1="20" x2="64" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id="v-back" x1="60" y1="20" x2="106" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9368F7" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id="v-front" x1="64" y1="28" x2="112" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B794F6" />
            <stop offset="100%" stopColor="#9B7BF7" />
          </linearGradient>
          <linearGradient id="v-fold" x1="48" y1="68" x2="66" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4C1D95" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#4C1D95" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <polygon points="14,20 44,20 74,84 48,108" fill="url(#v-left)" />
        <polygon points="73,20 105,20 69,100 48,108" fill="url(#v-back)" />
        <polygon points="48,108 66,68 74,84" fill="url(#v-fold)" />
        <polygon points="81,28 114,28 79,108 48,108" fill="url(#v-front)" />
      </svg>
      {showWordmark && (
        <span className="text-[17px] font-bold tracking-[-0.03em] text-[#1E1B4B]">
          Vaulty
        </span>
      )}
    </div>
  );
}
