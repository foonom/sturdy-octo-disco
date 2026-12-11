import { useEffect, useRef, useState } from "react";
import type { Solution, Step, StepKind } from "../core/types";
import { plainMath } from "../core/plain";
import { LEVEL_LABEL } from "../core/topics";
import { buildShareUrl, copyText } from "../lib/share";
import { GraphPanel } from "./GraphPanel";
import { Math } from "./Math";
import { AlertIcon, ArrowLeft, CheckIcon, CopyIcon, LinkIcon, ShieldIcon } from "./Icons";

interface SolutionViewProps {
  solution: Solution;
  query: string;
  theme: "light" | "dark";
  onEdit: () => void;
}

const TIER_META = {
  A: {
    label: "Tier A",
    name: "Full derivation",
    note: "Every move is derived and explained — nothing is skipped.",
  },
  B: {
    label: "Tier B",
    name: "Guided derivation",
    note: "The key moves are derived; some routine algebra is condensed.",
  },
  C: {
    label: "Tier C",
    name: "Computed + checked",
    note: "The CAS computed the result and Stepwise verified it independently. A full derivation is not available for this problem.",
  },
} as const;

const KIND_LABEL: Record<StepKind, string> = {
  given: "Setup",
  rewrite: "Rewrite",
  rule: "Rule",
  substitute: "Substitute",
  simplify: "Simplify",
  solve: "Solve",
  verify: "Check",
  answer: "Answer",
};

function ruleLabel(rule: string): string {
  return rule.replace(/[-_]/g, " ").trim();
}

function StepRow({ step, index }: { step: Step; index: number }) {
  const number = String(index + 1).padStart(2, "0");
  return (
    <li className={`step step--${step.kind}`}>
      <div className="step__rail" aria-hidden="true">
        <span className="step__number">{number}</span>
        <span className="step__line" />
      </div>
      <div className="step__card">
        <header className="step__head">
          <span className="step__kind">{KIND_LABEL[step.kind]}</span>
          <h3 className="step__title">{step.title}</h3>
          {step.rule && step.rule !== "rewrite" ? (
            <code className="rule-tag" title="Internal rule name">
              {ruleLabel(step.rule)}
            </code>
          ) : null}
        </header>
        {step.latex ? <Math latex={step.latex} block className="step__math" /> : null}
        {step.detail ? <p className="step__detail">{step.detail}</p> : null}
      </div>
    </li>
  );
}

export function SolutionView({ solution, query, theme, onEdit }: SolutionViewProps) {
  const [copyState, setCopyState] = useState<{ kind: "link" | "latex"; ok: boolean } | null>(null);
  const [shareUrl, setShareUrl] = useState(() => buildShareUrl(query));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setShareUrl(buildShareUrl(query));
  }, [query]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const flash = (kind: "link" | "latex", ok: boolean) => {
    setCopyState({ kind, ok });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState(null), 1800);
  };

  const copyLink = async () => {
    const ok = await copyText(shareUrl);
    flash("link", ok);
  };

  const copyLatex = async () => {
    const ok = await copyText(solution.answerLatex.join("\n\n"));
    flash("latex", ok);
  };

  const tier = TIER_META[solution.tier];
  const verification = solution.verification;
  const derivation = solution.steps.filter(
    (step) => step.kind !== "answer" && (step.kind !== "verify" || !verification),
  );
  const answerLatex = solution.answerLatex.join("\\qquad ");
  const hasAnswer = Boolean(answerLatex.trim());

  return (
    <section className="solution" id="solution" aria-labelledby="solution-heading">
      <div className="result-head">
        <div>
          <p className="eyebrow">
            Worked solution <span aria-hidden="true">/</span> {solution.topicTitle}
          </p>
          <h2 id="solution-heading" className="result-head__title">
            Here’s the working.
          </h2>
        </div>
        <div className="result-actions">
          <button
            type="button"
            className="btn btn--small"
            onClick={copyLink}
            aria-live="polite"
          >
            {copyState?.kind === "link" && copyState.ok ? <CheckIcon size={16} /> : <LinkIcon size={16} />}
            {copyState?.kind === "link" ? (copyState.ok ? "Link copied" : "Copy failed") : "Copy link"}
          </button>
          <button
            type="button"
            className="btn btn--small"
            onClick={copyLatex}
            aria-live="polite"
          >
            {copyState?.kind === "latex" && copyState.ok ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
            {copyState?.kind === "latex" ? (copyState.ok ? "LaTeX copied" : "Copy failed") : "Copy LaTeX"}
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={onEdit}>
            <ArrowLeft size={16} /> Edit input
          </button>
        </div>
      </div>

      <div className="result-meta">
        <span className={`level-chip level-chip--${solution.level}`}>{LEVEL_LABEL[solution.level]}</span>
        <span className="meta-sep" aria-hidden="true" />
        <span className="meta-topic">{solution.topicTitle}</span>
        {solution.method ? (
          <>
            <span className="meta-sep" aria-hidden="true" />
            <span className="meta-method">
              <span className="meta-label">Method</span> {solution.method}
            </span>
          </>
        ) : null}
        <span className="meta-spacer" />
        <span className={`tier-badge tier-badge--${solution.tier.toLowerCase()}`} title={tier.note}>
          <span className="tier-badge__tier">{tier.label}</span>
          <span className="tier-badge__name">{tier.name}</span>
        </span>
      </div>

      <div className="answer-card">
        <div className="answer-card__head">
          <span>Answer</span>
          {solution.answerLatex.length > 1 && solution.topic !== "lines" ? (
            <span className="answer-card__count">{solution.answerLatex.length} results</span>
          ) : (
            <span className="answer-card__count">exact</span>
          )}
        </div>
        <div className="answer-card__body">
          {hasAnswer ? (
            <Math latex={answerLatex} block className="answer-math" />
          ) : (
            <p className="answer-empty">The solver did not produce a closed form.</p>
          )}

          <div className={`tier-note tier-note--${solution.tier.toLowerCase()}`}>
            <span className="tier-note__stamp">{tier.label}</span>
            <p>{tier.note}</p>
          </div>

          {solution.warnings?.length ? (
            <ul className="warn-list">
              {solution.warnings.map((warning) => (
                <li key={warning}>
                  <AlertIcon size={17} /> {warning}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      {verification ? (
        <div className={`verify-card ${verification.ok ? "is-ok" : "is-bad"}`}>
          <div className="verify-card__icon">
            {verification.ok ? <ShieldIcon size={26} /> : <AlertIcon size={26} />}
          </div>
          <div className="verify-card__body">
            <p className="verify-card__label">
              {verification.ok ? "Independently checked" : "Check flagged a problem"}
            </p>
            <p className="verify-card__detail">{plainMath(verification.label)}</p>
            {verification.latex ? <Math latex={verification.latex} block className="verify-math" /> : null}
          </div>
          <span className="verify-card__stamp">{verification.ok ? "Verified" : "Review"}</span>
        </div>
      ) : null}

      {derivation.length > 0 ? (
        <div className="steps-block">
          <div className="steps-block__head">
            <h3>
              The steps <span className="steps-count">{derivation.length}</span>
            </h3>
            <p>Each line is a legal move, with the reason it works.</p>
          </div>
          <ol className="steps-list">
            {derivation.map((step, index) => (
              <StepRow step={step} index={index} key={step.id} />
            ))}
          </ol>
        </div>
      ) : (
        <div className="steps-block">
          <div className="steps-block__head">
            <h3>No derivation available</h3>
            <p>This answer is computed and verified, but Stepwise cannot show human-style working for it yet.</p>
          </div>
        </div>
      )}

      {solution.plot ? (
        <section className="graph-block" aria-label="Graph">
          <div className="graph-block__head">
            <h3>See it</h3>
            <p>{solution.plot.points?.length ? "Roots and key points are marked." : "The curve behind the algebra."}</p>
          </div>
          <GraphPanel plot={solution.plot} theme={theme} />
        </section>
      ) : null}

      {solution.notes?.length ? (
        <section className="notes-block" aria-label="Notes">
          <h3>Notes</h3>
          <ul>
            {solution.notes.map((note) => (
              <li key={note}>{plainMath(note)}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
