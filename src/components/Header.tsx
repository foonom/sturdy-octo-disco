import { GithubIcon, GridIcon, HistoryIcon, Moon, Sun } from "./Icons";

interface HeaderProps {
  theme: "light" | "dark";
  historyCount: number;
  onHome: () => void;
  onOpenLibrary: () => void;
  onOpenHistory: () => void;
  onToggleTheme: () => void;
}

export const REPO_URL = "https://github.com/foonom/sturdy-octo-disco";

export function Header({
  theme,
  historyCount,
  onHome,
  onOpenLibrary,
  onOpenHistory,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="site-header__bar">
        <button type="button" className="brand" onClick={onHome} aria-label="Stepwise home">
          <span className="brand__mark" aria-hidden="true">
            <span>Σ</span>
          </span>
          <span className="brand__text">
            <span className="brand__name">Stepwise</span>
            <span className="brand__tag">shows its work</span>
          </span>
        </button>

        <div className="header-status" aria-hidden="true">
          <span className="status-dot" />
          <span>Client-side engine</span>
        </div>

        <nav className="site-nav" aria-label="Main">
          <button type="button" className="nav-btn nav-btn--library" onClick={onOpenLibrary}>
            <GridIcon size={18} />
            <span>Topics</span>
          </button>
          <button type="button" className="nav-btn" onClick={onOpenHistory}>
            <HistoryIcon size={18} />
            <span>History</span>
            {historyCount > 0 ? <span className="nav-count">{historyCount}</span> : null}
          </button>
          <a
            className="icon-btn nav-btn--github"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="View source on GitHub"
            title="View source on GitHub"
          >
            <GithubIcon size={19} />
          </a>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </nav>
      </div>
    </header>
  );
}
