/** Reddi-REDD mark (#97): a citation chip whose check says the figure was proven. */
export function Brandmark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg className="brandmark" width={size} height={size} viewBox="0 0 64 64" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#151A2E" stroke="#8B6CFF" strokeWidth="3" />
      <path d="M22 18h-6v28h6M42 18h6v28h-6" fill="none" stroke="#7DB8FF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24.5 32.5l5.5 5.5 10-12" fill="none" stroke="#3CCF91" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Top bar shared by every page: mark, name, and an optional slot on the right. */
export function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <nav className="topbar" aria-label="Reddi-REDD">
      <a href="/" className="wordmark">
        <Brandmark size={30} />
        <span>Reddi-REDD</span>
      </a>
      {children && <div className="topbar-side">{children}</div>}
    </nav>
  );
}
