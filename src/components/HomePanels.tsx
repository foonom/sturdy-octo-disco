import { LEVELS, TOPICS } from "../core/topics";
import type { Level } from "../core/types";
import { ArrowRight, CheckIcon, Spark } from "./Icons";

interface HomePanelsProps {
  onPick: (example: string) => void;
  onBrowseLevel: (level: Level) => void;
}

const LEVEL_COPY: Record<Level, { kicker: string; blurb: string; examples: string[]; accent: string }> = {
  school: {
    kicker: "Arithmetic → quadratics",
    blurb: "Order of operations, fractions, percentages, equations, lines and simultaneous systems.",
    examples: ["3/4 + 5/6", "2x + 5 = 17", "x^2 - 5x + 6 = 0"],
    accent: "lime",
  },
  sixth: {
    kicker: "Calculus → matrices",
    blurb: "Differentiation, integration, logs, sequences, vectors, matrices and numerical methods.",
    examples: ["diff(x^3 sin(x), x)", "integrate(x e^x, x)", "det(matrix([1,2],[3,4]))"],
    accent: "lilac",
  },
  university: {
    kicker: "Limits → ODEs",
    blurb: "Limits, Taylor series, complex numbers, differential equations and Laplace transforms.",
    examples: ["limit(sin(x)/x, x, 0)", "taylor(exp(x), x, 0, 5)", "ode(y' = 2y)"],
    accent: "orange",
  },
};

export function HomePanels({ onPick, onBrowseLevel }: HomePanelsProps) {
  return (
    <div className="home">
      <section className="home-section" aria-labelledby="levels-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Three shelves, one engine</p>
            <h2 id="levels-heading">Start where you are.</h2>
          </div>
          <p className="section-head__aside">
            {TOPICS.length} topics across school, sixth form and university — each with a real worked example.
          </p>
        </div>

        <div className="level-cards">
          {LEVELS.map((entry) => {
            const copy = LEVEL_COPY[entry.id];
            const count = TOPICS.filter((topic) => topic.level === entry.id).length;
            return (
              <article className={`level-card level-card--${copy.accent}`} key={entry.id}>
                <div className="level-card__top">
                  <span className="level-card__count">{String(count).padStart(2, "0")}</span>
                  <span className="level-card__kicker">{copy.kicker}</span>
                </div>
                <h3>{entry.label}</h3>
                <p>{copy.blurb}</p>
                <div className="level-card__examples">
                  {copy.examples.map((example) => (
                    <button type="button" key={example} className="level-card__example" onClick={() => onPick(example)}>
                      {example}
                    </button>
                  ))}
                </div>
                <button type="button" className="level-card__browse" onClick={() => onBrowseLevel(entry.id)}>
                  Browse {count} topics <ArrowRight size={17} />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="home-section" aria-labelledby="tiers-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">No invented derivations</p>
            <h2 id="tiers-heading">Every answer is labelled.</h2>
          </div>
          <p className="section-head__aside">
            You can always tell how much working you are getting — and whether the answer was checked
            independently.
          </p>
        </div>

        <div className="tier-cards">
          <article className="tier-card tier-card--a">
            <div className="tier-card__stamp">A</div>
            <div>
              <h3>Full derivation</h3>
              <p>Every move is derived, with the rule and the reason. This is the gold standard.</p>
              <span className="tier-card__tag">
                <CheckIcon size={14} /> Complete working
              </span>
            </div>
          </article>
          <article className="tier-card tier-card--b">
            <div className="tier-card__stamp">B</div>
            <div>
              <h3>Guided derivation</h3>
              <p>The important moves are shown; routine algebra may be collapsed into one honest line.</p>
              <span className="tier-card__tag">
                <Spark size={14} /> Key moves shown
              </span>
            </div>
          </article>
          <article className="tier-card tier-card--c">
            <div className="tier-card__stamp">C</div>
            <div>
              <h3>Computed + checked</h3>
              <p>The CAS produced the result and Stepwise verified it by substitution. No fake steps.</p>
              <span className="tier-card__tag">
                <CheckIcon size={14} /> Independently verified
              </span>
            </div>
          </article>
        </div>
      </section>

      <section className="manifesto" aria-label="Privacy and scope">
        <span className="manifesto__mark" aria-hidden="true">
          §
        </span>
        <p>
          Stepwise is a <strong>client-side computer algebra system</strong>. The solver, the step
          generator and the plots all run in your browser tab. There is no account, no API key, no
          analytics and no shadow backend.
        </p>
        <p className="manifesto__small">A learning aid — not a proof checker. Check important results.</p>
      </section>
    </div>
  );
}
