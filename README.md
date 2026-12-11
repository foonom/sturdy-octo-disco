# Stepwise

**A computer algebra system that shows its work.**

Stepwise is a static, client-side CAS for students and anyone who wants to see the derivation instead of just the answer. Type an equation or a command; it picks a method, builds a numbered solution, typesets it with KaTeX, and verifies the result.

**Live target:** <https://foonom.github.io/sturdy-octo-disco/> (enable the `gh-pages` branch in Settings → Pages).

- 30 topics and 94 curated examples, from arithmetic to differential equations
- Exact arithmetic by default, optional decimals
- Real step generators, with an honest A/B/C quality label
- Independent verification of answers
- Web Worker solving so the page stays responsive
- Dark mode, topic search, history, share links, print styles
- No account, API key, server, tracking or runtime network requests

## Try it

```text
2x + 5 = 17
x^2 - 5x + 6 = 0
3/4 + 5/6
diff(x^3 sin(x), x)
integrate(1/(x^2-1), x)
limit(sin(x)/x, x, 0)
rref(matrix([1,2,3],[4,5,6]))
eigen(matrix([2,1],[1,2]))
ode(y'' + 3y' + 2y = 0)
complexpow(1 + i, 8)
gcd(48, 18)
```

The browser library organizes examples by school, sixth form and university level. Common LaTeX and Unicode notation is normalized, including `\frac`, `\sqrt`, `\pi`, `\cdot`, `≤`, `×`, `÷` and superscripts.

## Honesty tiers

Every answer is labelled by how it was produced:

| Tier | Label | What you get |
|---|---|---|
| **A** | Full derivation | Every algebraic move, with the rule and the reason. |
| **B** | Guided derivation | The important moves; routine algebra condensed and labelled. |
| **C** | Computed + checked | A CAS result plus an independent check. The UI explicitly says a full derivation is unavailable. |

Stepwise never invents a derivation to fill the timeline. If a solver cannot explain a result, it says so.

Verification is a real operation: roots are substituted, antiderivatives differentiated, factors expanded, matrix inverses multiplied back, and ODE residuals tested. Failed checks are shown, not hidden.

## Quick start

Requires Node.js 20+ (the CI uses Node 22).

```bash
npm ci
npm run dev        # http://localhost:5173
```

Production checks:

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

## Architecture

```text
src/
  App.tsx, main.tsx
  components/      header, composer, topic library, solution view, graph, history
  core/
    solve.ts       dispatcher, command parsing, fallbacks
    cas.ts         the single Nerdamer adapter
    ast.ts         tokenizer, parser, AST helpers
    normalize.ts   LaTeX/Unicode normalization
    fraction.ts    exact rational arithmetic
    steps.ts       step builder and verification helpers
    topics.ts      topic metadata and curated examples
    solvers/       arithmetic, equations, algebra, calculus, matrices, ...
  worker/          solver worker + timeout/respawn client
  lib/             share links and local history
  styles/          neobrutalist design system
tests/             solver, topics, properties and UI tests
```

The React UI calls `solveAsync()` in `src/worker/client.ts`. The worker owns the CAS, so Nerdamer is not in the initial bundle. A dynamic import fallback keeps tests and environments without module workers working.

**Guardrails:** 600-character input cap, 7-second worker timeout, terminate/respawn, KaTeX `trust: false`, no `eval`.

## Testing

```bash
npm test
```

The suite currently contains **119 tests**:

- 16 worked-solution assertions across arithmetic, equations, algebra, calculus, matrices, number theory, statistics and complex numbers
- All **94** curated topic examples
- 3 fast-check algebraic properties
- 6 UI flows: solve, topic filtering, history, share URL restore, theme persistence and errors

## Build and deploy

`vite.config.ts` uses `base: './'`, so the static build works from the GitHub Pages project subpath. There is no client router; the problem is stored in `#q=...`.

`.github/workflows/deploy.yml` runs typecheck, tests, build, and publishes `dist/` to an orphan `gh-pages` branch.

```bash
npm run deploy     # manual publish with the gh-pages package
```

### Owner actions

1. **Add the deploy workflow.** The ready-to-use file is `.github/workflows/deploy.yml`, with a copy at `docs/deploy-workflow.yml` that is safe to push. The agent’s GitHub App token has `contents: write` but not `workflows: write`, so GitHub rejects pushes that modify workflow files. Add it through the GitHub UI (copy `docs/deploy-workflow.yml` into `.github/workflows/deploy.yml`) or use an appropriately scoped token.
2. **Enable Pages:** Settings → Pages → Deploy from a branch → `gh-pages` / root.
3. Verify <https://foonom.github.io/sturdy-octo-disco/> returns 200 and loads the worker/font assets.

## Privacy

Everything runs in the browser. There are no cookies, analytics, remote fonts, API calls or hidden backends. The last 20 solved problems are stored in the browser’s `localStorage`; the theme choice is stored there too. Share links contain the problem text in the URL hash.

## Limitations

- This is a learning aid, not a proof checker. Verify important results independently.
- Long-tail inputs may return a verified Tier C result rather than a derivation.
- Inequalities are handled by a direct solver because Nerdamer’s inequality support is unreliable.
- Some university topics (for example multivariable calculus and series convergence) are not part of v1.
- The site must be served over HTTP(S) for module workers; opening `index.html` from the filesystem is not supported.

## Documentation

- [`AGENTS.md`](AGENTS.md) — architecture, invariants, Nerdamer quirks and contribution rules
- [`docs/PLAN.md`](docs/PLAN.md) — product plan, design system, coverage, testing and deployment status

Built with [React](https://react.dev/), [Vite](https://vite.dev/), [Nerdamer](https://nerdamer.com/), [KaTeX](https://katex.org/) and a custom canvas plotter. No external runtime assets.
