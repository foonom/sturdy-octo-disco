import { useCallback, useEffect, useRef, useState } from "react";
import type { Level, Solution } from "./core/types";
import { SolveError } from "./core/types";
import { TOPICS } from "./core/topics";
import { Header } from "./components/Header";
import { Composer } from "./components/Composer";
import { HomePanels } from "./components/HomePanels";
import { SolutionView } from "./components/SolutionView";
import { TopicLibrary } from "./components/TopicLibrary";
import { HistoryPanel } from "./components/HistoryPanel";
import { AlertIcon, ArrowRight, CheckIcon, GridIcon, ShieldIcon } from "./components/Icons";
import { solveAsync } from "./worker/client";
import { readQueryFromHash, writeQueryToHash } from "./lib/share";
import { loadHistory, pushHistory, saveHistory, type HistoryEntry } from "./lib/history";

const HERO_EXAMPLES = [
  "2x + 5 = 17",
  "x^2 - 5x + 6 = 0",
  "integrate(3x^2 + 2x, x)",
  "y = 2x + 1\ny = -x + 7",
];

const ERROR_SUGGESTIONS = ["x^2 - 5x + 6 = 0", "diff(x^3 sin(x), x)", "2x + 3y = 12\nx - y = 1"];

type Phase =
  | { status: "idle" }
  | { status: "loading"; query: string }
  | { status: "done"; query: string; solution: Solution }
  | { status: "error"; query: string; message: string; hint?: string };

const THEME_KEY = "stepwise.theme";

function initialTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* storage may be unavailable */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function scrollToId(id: string) {
  const element = document.getElementById(id);
  if (!element?.scrollIntoView) return;
  try {
    element.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  } catch {
    /* older browsers */
  }
}

function loadingLabel(query: string): string {
  const flat = query.replace(/\s+/g, " ").trim();
  return flat.length > 52 ? `${flat.slice(0, 52)}…` : flat;
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>({ status: "idle" });
  const [approx, setApprox] = useState(false);
  const [level, setLevel] = useState<Level | "all">("all");
  const [topicQuery, setTopicQuery] = useState("");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestTicket = useRef(0);
  const initialHashChecked = useRef(false);
  const solveRef = useRef<(raw: string) => Promise<void>>(async () => {});

  const solve = useCallback(
    async (raw: string) => {
      const query = raw.trim();
      if (!query) {
        inputRef.current?.focus();
        return;
      }
      setInput(raw);
      setLibraryOpen(false);
      setPhase({ status: "loading", query });
      const ticket = ++requestTicket.current;
      try {
        const solution = await solveAsync(query, { approx });
        if (ticket !== requestTicket.current) return;
        setPhase({ status: "done", query, solution });
        writeQueryToHash(query);
        setHistory((current) =>
          pushHistory(current, {
            query,
            topicTitle: solution.topicTitle,
            level: solution.level,
            at: Date.now(),
          }),
        );
        window.setTimeout(() => scrollToId("solution"), 80);
      } catch (error) {
        if (ticket !== requestTicket.current) return;
        const solveError = error instanceof SolveError ? error : undefined;
        setPhase({
          status: "error",
          query,
          message: solveError?.message ?? (error as Error)?.message ?? "The solver failed unexpectedly.",
          hint: solveError?.hint,
        });
        writeQueryToHash(query);
        window.setTimeout(() => scrollToId("solver-error"), 80);
      }
    },
    [approx],
  );

  useEffect(() => {
    solveRef.current = solve;
  }, [solve]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#151518" : "#f3ecd8");
  }, [theme]);

  useEffect(() => {
    if (initialHashChecked.current) return;
    initialHashChecked.current = true;
    const query = readQueryFromHash();
    if (!query) return;
    setInput(query);
    void solveRef.current(query);
  }, []);

  useEffect(() => {
    const handleHash = () => {
      const query = readQueryFromHash();
      if (!query) return;
      setHistoryOpen(false);
      setInput(query);
      void solveRef.current(query);
    };
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  useEffect(() => {
    const title =
      phase.status === "done" || phase.status === "loading"
        ? `${loadingLabel(phase.query)} — Stepwise`
        : "Stepwise — a CAS that shows its work";
    document.title = title;
  }, [phase]);

  const goHome = () => {
    requestTicket.current++;
    setPhase({ status: "idle" });
    setInput("");
    writeQueryToHash("");
    window.setTimeout(() => {
      inputRef.current?.focus();
      try {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      } catch {
        /* jsdom and older browsers */
      }
    }, 20);
  };

  const focusComposer = () => {
    scrollToId("composer");
    inputRef.current?.focus();
  };

  const openLibrary = () => {
    setLibraryOpen(true);
    scrollToId("topic-library");
  };

  const browseLevel = (next: Level) => {
    setLevel(next);
    setTopicQuery("");
    setLibraryOpen(true);
    scrollToId("topic-library");
  };

  const pickTopic = (example: string) => {
    setInput(example);
    void solve(example);
  };

  const clearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  const announcement =
    phase.status === "loading"
      ? `Solving ${loadingLabel(phase.query)}`
      : phase.status === "done"
        ? `Solved ${loadingLabel(phase.query)} with a tier ${phase.solution.tier} result`
        : phase.status === "error"
          ? `Could not solve ${loadingLabel(phase.query)}: ${phase.message}`
          : "";

  const compact = phase.status !== "idle";

  return (
    <div className={`app ${compact ? "app--result" : ""}`}>
      <Header
        theme={theme}
        historyCount={history.length}
        onHome={goHome}
        onOpenLibrary={openLibrary}
        onOpenHistory={() => setHistoryOpen(true)}
        onToggleTheme={() => setTheme((current) => (current === "light" ? "dark" : "light"))}
      />

      <main>
        <section className={`hero ${compact ? "hero--compact" : ""}`} id="composer">
          {!compact ? (
            <div className="hero__copy">
              <p className="eyebrow hero__kicker">
                <span className="status-dot" />
                A computer algebra system
              </p>
              <h1>
                Maths that
                <br />
                <mark>shows its work.</mark>
              </h1>
              <p className="hero__lede">
                Type an equation, a derivative or a matrix. Stepwise picks a method, derives the answer
                line by line, and tells you honestly how much working it can show.
              </p>
              <ul className="hero__badges" aria-label="How Stepwise works">
                <li>
                  <CheckIcon size={15} /> Steps, not just answers
                </li>
                <li>
                  <ShieldIcon size={15} /> Answers get checked
                </li>
                <li>
                  <span className="badge-dot" /> 100% in your browser
                </li>
              </ul>

              <div className="hero__proof" aria-hidden="true">
                <div className="hero__proof-head">
                  <span>Worked example</span>
                  <span className="proof-tier">Tier A</span>
                </div>
                <div className="proof-row">
                  <span className="proof-num">01</span>
                  <span className="proof-math">x² − 5x + 6 = 0</span>
                </div>
                <div className="proof-row">
                  <span className="proof-num">02</span>
                  <span>
                    <span className="proof-reason">Factorise</span>
                    <span className="proof-math">(x − 2)(x − 3) = 0</span>
                  </span>
                </div>
                <div className="proof-row proof-row--answer">
                  <span className="proof-num">03</span>
                  <span className="proof-math">x = 2 or x = 3</span>
                  <CheckIcon size={17} />
                </div>
              </div>
            </div>
          ) : null}

          <div className="hero__solver">
            {!compact ? (
              <div className="hero__solver-head">
                <span className="console-label">Problem console</span>
                <span className="console-status">
                  <span className="status-dot" /> engine ready
                </span>
              </div>
            ) : (
              <div className="hero__solver-head hero__solver-head--compact">
                <span className="console-label">Solve another</span>
                <span className="console-status">
                  <span className="status-dot" />
                  {phase.status === "loading" ? "working" : "engine ready"}
                </span>
              </div>
            )}
            <Composer
              value={input}
              onChange={setInput}
              onSubmit={() => void solve(input)}
              busy={phase.status === "loading"}
              approx={approx}
              onApproxChange={setApprox}
              inputRef={inputRef}
              examples={compact ? [] : HERO_EXAMPLES}
              onExample={pickTopic}
              compact={compact}
            />
            <p className="hero__solver-foot">
              <span>Exact by default</span>
              <span aria-hidden="true">✦</span>
              <span>6 second guard</span>
              <span aria-hidden="true">✦</span>
              <span>KaTeX typeset</span>
            </p>
          </div>

          {!compact ? (
            <>
              <span className="hero-sticker" aria-hidden="true">
                100% local
              </span>
              <div className="hero-blocks" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
            </>
          ) : null}
        </section>

        {!compact ? (
          <div className="fact-strip" aria-label="At a glance">
            <span>
              <strong>{TOPICS.length}</strong> topics
            </span>
            <span>
              <strong>A/B/C</strong> honesty tiers
            </span>
            <span>
              <strong>0</strong> servers
            </span>
            <span>
              <strong>∞</strong> retries
            </span>
          </div>
        ) : null}

        <div className="page-shell">
          <TopicLibrary
            level={level}
            onLevel={setLevel}
            query={topicQuery}
            onQuery={setTopicQuery}
            onPick={pickTopic}
            open={libraryOpen}
            onClose={() => setLibraryOpen(false)}
          />
          {libraryOpen ? (
            <button
              type="button"
              className="library-scrim"
              onClick={() => setLibraryOpen(false)}
              aria-label="Close topic library"
            />
          ) : null}

          <div className="content">
            <p className="sr-only" role="status" aria-live="polite">
              {announcement}
            </p>

            {phase.status === "loading" ? (
              <section className="status-panel loading-panel" aria-label="Solving">
                <div className="loading-panel__left">
                  <span className="loading-spinner" aria-hidden="true">
                    <span />
                  </span>
                  <div>
                    <p className="eyebrow">Deriving</p>
                    <h2>{loadingLabel(phase.query)}</h2>
                    <p className="loading-panel__copy">
                      Matching a solver, building the steps and running an independent check. This tab
                      stays responsive while the worker crunches.
                    </p>
                  </div>
                </div>
                <div className="loading-bars" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              </section>
            ) : null}

            {phase.status === "error" ? (
              <section className="status-panel error-panel" id="solver-error" role="alert">
                <div className="error-panel__stamp" aria-hidden="true">
                  <AlertIcon size={30} />
                </div>
                <div className="error-panel__body">
                  <p className="eyebrow">Could not solve</p>
                  <h2>{phase.message}</h2>
                  {phase.hint ? <p className="error-panel__hint">{phase.hint}</p> : null}
                  <code className="error-panel__query">{phase.query}</code>
                  <div className="error-panel__actions">
                    <button type="button" className="btn btn--primary" onClick={focusComposer}>
                      <ArrowRight size={17} /> Edit input
                    </button>
                    <button type="button" className="btn" onClick={openLibrary}>
                      <GridIcon size={17} /> Browse topics
                    </button>
                  </div>
                  <div className="error-suggestions">
                    <span>Try instead:</span>
                    <div className="chip-row">
                      {ERROR_SUGGESTIONS.map((example) => (
                        <button
                          type="button"
                          key={example}
                          className="example-chip"
                          onClick={() => pickTopic(example)}
                        >
                          {example.replace(/\n/g, " & ")}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            ) : null}

            {phase.status === "done" ? (
              <SolutionView
                solution={phase.solution}
                query={phase.query}
                theme={theme}
                onEdit={focusComposer}
              />
            ) : null}

            {phase.status === "idle" ? (
              <HomePanels onPick={pickTopic} onBrowseLevel={browseLevel} />
            ) : null}
          </div>
        </div>
      </main>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <div className="site-footer__brand">
            <span className="brand__mark brand__mark--small" aria-hidden="true">
              <span>Σ</span>
            </span>
            <div>
              <strong>Stepwise</strong>
              <span>A CAS that shows its work.</span>
            </div>
          </div>
          <p className="site-footer__meta">
            Built with Nerdamer and KaTeX. Every expression is normalised and rendered locally. Use it
            as a learning aid, not an oracle.
          </p>
          <div className="site-footer__links">
            <button type="button" className="link-btn" onClick={focusComposer}>
              Solve something
            </button>
            <span aria-hidden="true">/</span>
            <a className="link-btn" href="https://nerdamer.com/" target="_blank" rel="noreferrer">
              Nerdamer
            </a>
          </div>
        </div>
      </footer>

      <HistoryPanel
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onPick={(query) => {
          setHistoryOpen(false);
          void solve(query);
        }}
        onClear={clearHistory}
      />
    </div>
  );
}
