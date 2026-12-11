import { LEVELS, TOPICS } from "../core/topics";
import type { Level } from "../core/types";
import { BookIcon, ChevronDown, SearchIcon, XIcon } from "./Icons";

interface TopicLibraryProps {
  level: Level | "all";
  onLevel: (level: Level | "all") => void;
  query: string;
  onQuery: (query: string) => void;
  onPick: (example: string) => void;
  open: boolean;
  onClose: () => void;
}

const LEVEL_ACCENT: Record<Level, string> = {
  school: "lime",
  sixth: "lilac",
  university: "orange",
};

export function TopicLibrary({
  level,
  onLevel,
  query,
  onQuery,
  onPick,
  open,
  onClose,
}: TopicLibraryProps) {
  const needle = query.trim().toLowerCase();
  const filtered = TOPICS.filter((topic) => {
    if (level !== "all" && topic.level !== level) return false;
    if (!needle) return true;
    return (
      topic.title.toLowerCase().includes(needle) ||
      topic.blurb.toLowerCase().includes(needle) ||
      topic.examples.some((example) => example.toLowerCase().includes(needle))
    );
  });

  const groups = LEVELS.map((entry) => ({
    ...entry,
    topics: filtered.filter((topic) => topic.level === entry.id),
  })).filter((group) => group.topics.length > 0);

  return (
    <aside className={`library ${open ? "library--open" : ""}`} id="topic-library" aria-label="Topic library">
      <div className="library__head">
        <div>
          <p className="eyebrow">Library</p>
          <h2 className="library__title">
            <BookIcon size={20} /> Browse topics
          </h2>
        </div>
        <button type="button" className="icon-btn library__close" onClick={onClose} aria-label="Close topics">
          <XIcon size={19} />
        </button>
      </div>

      <div className="library__search">
        <SearchIcon size={18} />
        <input
          type="search"
          placeholder="Search topics…"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          aria-label="Search topics and examples"
        />
        {query ? (
          <button type="button" className="library__search-clear" onClick={() => onQuery("")} aria-label="Clear search">
            <XIcon size={15} />
          </button>
        ) : null}
      </div>

      <div className="level-tabs" role="group" aria-label="Filter by level">
        <button
          type="button"
          className={`level-tab ${level === "all" ? "is-active" : ""}`}
          onClick={() => onLevel("all")}
          aria-pressed={level === "all"}
        >
          All <span>{TOPICS.length}</span>
        </button>
        {LEVELS.map((entry) => (
          <button
            type="button"
            key={entry.id}
            className={`level-tab level-tab--${LEVEL_ACCENT[entry.id]} ${level === entry.id ? "is-active" : ""}`}
            onClick={() => onLevel(entry.id)}
            aria-pressed={level === entry.id}
          >
            {entry.short}{" "}
            <span>{TOPICS.filter((topic) => topic.level === entry.id).length}</span>
          </button>
        ))}
      </div>

      <div className="library__list">
        {groups.map((group) => (
          <section className="topic-group" key={group.id} aria-labelledby={`group-${group.id}`}>
            <h3 className="topic-group__title" id={`group-${group.id}`}>
              <span className={`dot dot--${LEVEL_ACCENT[group.id]}`} />
              {group.label}
              <span className="topic-group__count">{group.topics.length}</span>
            </h3>
            {group.topics.map((topic) => (
              <details className={`topic topic--${LEVEL_ACCENT[topic.level]}`} key={topic.id}>
                <summary className="topic__summary">
                  <span className="topic__name">{topic.title}</span>
                  <ChevronDown size={17} className="topic__chevron" />
                </summary>
                <div className="topic__panel">
                  <p className="topic__blurb">{topic.blurb}</p>
                  <div className="topic__examples">
                    {topic.examples.map((example) => (
                      <button
                        type="button"
                        key={example}
                        className="topic__example"
                        onClick={() => onPick(example)}
                        title={`Solve: ${example.replace(/\n/g, " & ")}`}
                      >
                        {example.replace(/\n/g, " · ")}
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            ))}
          </section>
        ))}

        {filtered.length === 0 ? (
          <div className="library__empty">
            <p>No topic matches “{query}”.</p>
            <button type="button" className="link-btn" onClick={() => onQuery("")}>
              Clear search
            </button>
          </div>
        ) : null}
      </div>

      <p className="library__foot">
        <span className="status-dot" /> All solvers run in this tab.
      </p>
    </aside>
  );
}
