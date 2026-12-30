export function TrenzoLogo({ compact = false, subtitle = 'Admin Console' }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      {/* Geometric T monogram inspired by ref/TRENZO Gold Monogram Logo.png */}
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="trenzoGold" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5D372" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#A67C1E" />
          </linearGradient>
        </defs>
        <polygon points="6,10 29,10 23,19 13,19" fill="url(#trenzoGold)" />
        <polygon points="34,10 58,10 50,19 30,19 30,54 22,46 22,22" fill="url(#trenzoGold)" />
        <polygon points="34,23 42,23 42,46 34,54" fill="url(#trenzoGold)" />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-base font-extrabold tracking-[0.16em] text-textPrimary">
            TRENDZO
          </span>
          {subtitle && (
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
