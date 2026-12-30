export function JarvisLogo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        stroke="url(#jarvis-ring-grad)"
        strokeWidth="1.75"
        strokeDasharray="6 3.5"
        opacity="0.85"
      />
      <circle
        cx="20"
        cy="20"
        r="11.5"
        stroke="#38bdf8"
        strokeWidth="1.5"
        opacity="0.6"
      />
      <path
        d="M20 9.5L26 20L20 30.5L14 20L20 9.5Z"
        stroke="#e2b96f"
        strokeWidth="1.4"
        fill="rgba(56, 189, 248, 0.14)"
      />
      <circle cx="20" cy="20" r="3" fill="#eef4ff" />
      <defs>
        <linearGradient id="jarvis-ring-grad" x1="3" y1="3" x2="37" y2="37">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#e2b96f" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
    </svg>
  );
}
