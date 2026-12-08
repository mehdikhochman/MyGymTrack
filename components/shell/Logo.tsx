// Progress mark: a rising line in a rounded square — upward progression.
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--accent)" />
      <path d="M14 46 L27 33 L35 40 L50 22" fill="none" stroke="var(--accent-ink)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M40 20 H52 V32" fill="none" stroke="var(--accent-ink)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-lg font-bold tracking-tight">
      <LogoMark size={30} />
      Progress
    </span>
  );
}
