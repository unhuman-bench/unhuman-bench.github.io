import type { ReactNode } from 'react';
import { SiteBrand } from './SiteBrand';
import { RefreshButton } from './RefreshButton';
import { GuideLink } from './Guide';

export function SunIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>;
}

export function MoonIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>;
}

export function SiteHeader({ name, children, theme, onToggleTheme, guideHref }: {
  name: string; children: ReactNode; theme: string; onToggleTheme: () => void; guideHref: string;
}) {
  return <header className="hero leaderboard-hero">
    <div className="leaderboard-header">
      <h1><SiteBrand name={name} /></h1>
      <div className="leaderboard-controls">{children}</div>
      <div className="leaderboard-tools">
        <RefreshButton />
        <button type="button" className="theme-toggle" onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
          {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
        </button>
        <GuideLink href={guideHref} />
      </div>
    </div>
  </header>;
}
