# AGENTS.md

Stepwise is a static, client-only computer algebra system that shows worked solutions.
Repository: `foonom/sturdy-octo-disco` · Target: <https://foonom.github.io/sturdy-octo-disco/>

## Commands

```bash
npm ci             # reproducible install
npm run dev        # Vite dev server
npm run typecheck  # tsc --noEmit (strict)
npm test           # Vitest, one run
npm run test:watch # Vitest watch
npm run build      # typecheck + production bundle
npm run preview    # preview dist/
npm run deploy     # build + publish dist/ to gh-pages
```

There is no lint script; keep TypeScript strict and follow the existing style.

## Architecture

- `src/core/` is pure TypeScript (no React, no DOM). `solve.ts` is the dispatcher; `solvers/*` contain the topic implementations.
- `src/core/cas.ts` is the **only** module that calls Nerdamer. Do not import Nerdamer elsewhere.
- `src/worker/solver.worker.ts` runs the solver off the main thread. `src/worker/client.ts` owns the 7-second timeout, worker termination/respawn and the dynamic fallback import.
- React components must call `solveAsync()` from `src/worker/client.ts`, never `solveDirect()` directly. Importing `solveDirect` into the UI pulls the entire CAS into the initial bundle.
- `src/core/steps.ts` provides `StepBuilder`. Every solver returns a `Solution` from `src/core/types.ts`.
- `src/core/topics.ts` is the single source of truth for the library, level filters and curated examples. Add/remove examples there.
- `src/styles/global.css` contains the whole neobrutalist design system. Prefer tokens (`--ink`, `--surface`, `--lime`, `--shadow`, `--border`) over new colours.
- `tests/` covers solver results, every curated topic example, fast-check properties and the main UI flows.

## Non-negotiables

1. **100% client-side.** No runtime `fetch`, WebSocket, analytics, fonts/CDNs, API keys or secrets. Everything must work on GitHub Pages after the first load.
2. **Never fabricate steps.** Displayed transformations must come from a solver. If a derivation is unavailable, return Tier C and an explicit "derivation not available" explanation plus an independent verification.
3. **Verification is real.** Substitute roots, differentiate antiderivatives, expand factors, check matrix inverses or ODE residuals. A failed check must be visible.
4. **No unsafe rendering.** KaTeX is configured with `trust: false`; never pass user input to `dangerouslySetInnerHTML` except the KaTeX-rendered output in `Math.tsx`.
5. **No `eval`/`Function` on user input.** Use the parser and the Nerdamer adapter.
6. **Keep `base: './'`** in `vite.config.ts` and keep navigation hash-based (`#q=...`). The app is served from a project subpath.
7. **Exact by default.** Decimal notes are opt-in through the `approx` solve option and must be labelled.
8. **Heavy dependencies need a note.** The CAS belongs in the worker or a dynamic import; do not add a charting or UI framework without measuring the bundle.

## Nerdamer 2.1 quirks

- Natural log is `log(x)`; `ln(x)` is not reliable. The adapter rewrites `ln(` to `log(`.
- Inverse trig uses `asin`, `acos`, `atan`; the adapter rewrites `arcsin`, `arccos`, `arctan`.
- `sqrt(x)` is stored/serialised as `x^(1/2)`. Use the AST helpers when detecting radicals.
- `defint` requires four arguments. Definite integrals go through the calculus solver rather than a one-off call.
- Matrix multiplication uses `.multiply()`; `coeffs()` returns an object whose coefficients live on `.coeffs`.
- Inequalities are not reliably supported by the CAS; the inequality solver handles them directly.
- The import is CommonJS/UMD. Runtime interop is verified in Vitest; keep the boundary in `cas.ts`.

## Adding a topic or solver

1. Add metadata and 2–4 real examples to `TOPICS` in `src/core/topics.ts`.
2. Implement a solver in `src/core/solvers/` using `StepBuilder` and `verification()`.
3. Add a route in `src/core/solve.ts` (natural detection and/or an explicit command). Update `normalize.ts` if a new verb is needed.
4. Give every result a tier: A for full derivations, B for guided derivations, C only with an independent check and explicit limitation.
5. Add fixture assertions to `tests/solver.test.ts`; the topic test automatically runs every curated example.
6. Run `npm run typecheck && npm test && npm run build`.
7. Update the coverage list in `README.md` and `docs/PLAN.md` if the advertised scope changed.

## Testing expectations

- Every curated example must produce at least one step, a non-empty answer, a valid tier and an answer step.
- Keep `tests/app.test.tsx` focused on user-visible behaviour: solve, library, history, share URL, theme and errors.
- Use fast-check for algebraic properties where a finite suite would miss cases.
- The jsdom setup stubs `ResizeObserver` and canvas contexts. Do not rely on real canvas drawing in tests.

## Deployment and permissions

- `.github/workflows/deploy.yml` builds, tests and publishes `dist/` to an orphan `gh-pages` branch.
- The GitHub App token currently used by agents has `contents: write` but **not** `workflows: write`. GitHub rejects pushes that create or modify `.github/workflows/*`. Add the workflow through the GitHub UI (or a token/App with the `workflows` permission); do not waste time retrying the same push.
- The owner must enable Pages: **Settings → Pages → Deploy from a branch → `gh-pages` / root**.
- `GITHUB_TOKEN` pushes do not trigger other workflows, so `npm run deploy` is the manual fallback.
- Pages creation itself cannot be done with the current token; the owner does it in repository settings.

## Design notes

- Neobrutalism: flat surfaces, thick ink borders, hard offset shadows, minimal radii, vivid flat accents, no gradients/glass/blur.
- Level accents: school lime, sixth-form lilac, university orange.
- Mathematics is always KaTeX; do not replace it with styled HTML.
- Respect `prefers-reduced-motion` and keep focus rings visible.
- Print styles should preserve the answer, verification and steps while hiding navigation and the hero.
