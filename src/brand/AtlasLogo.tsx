export function AtlasLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      className="atlas-logo"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="atlasAFill" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0066FF" />
        </linearGradient>
        <linearGradient id="atlasAFold" x1="40" y1="40" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        fill="url(#atlasAFill)"
        fillRule="evenodd"
        d="M32 4.8 57.2 57.2H45.1L40.6 47.4H23.4L18.9 57.2H6.8L32 4.8Zm-6.1 33.4h12.2L32 22.6 25.9 38.2Z"
      />
      <path fill="url(#atlasAFold)" d="M44.4 47.8 57.2 57.2H45.1L40.8 47.8Z" />
    </svg>
  )
}
