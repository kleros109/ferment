interface SourdoughLoafLogoProps {
  className?: string;
  size?: number;
}

/** Architectural monochrome sourdough boule mark, adapts via currentColor. */
export function SourdoughLoafLogo({ className = 'w-9 h-9', size }: SourdoughLoafLogoProps) {
  const style = size ? { width: size, height: size } : undefined;

  return (
    <div
      className={`relative flex items-center justify-center rounded-xl bg-[var(--accent-fill)] text-[var(--accent-ink)] shrink-0 ${className}`}
      style={style}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-6 h-6"
        aria-hidden="true"
      >
        {/* Boule silhouette */}
        <path
          d="M5 23.5C5 15.2 10.8 10 18 10C25.2 10 31 15.2 31 23.5C31 26.8 25.4 28 18 28C10.6 28 5 26.8 5 23.5Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Crisp scored ear curve */}
        <path
          d="M9.5 21.5C12.8 15.5 20.5 13.5 26.5 16.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M12.5 23C16.2 19 21.5 18 25.5 19"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.55"
        />
        {/* Rising warmth / fermentation arc */}
        <path
          d="M18 7V5.5M13.5 8L12.8 6.8M22.5 8L23.2 6.8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </svg>
    </div>
  );
}
