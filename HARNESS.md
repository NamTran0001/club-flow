# HARNESS.md — ClubFlow (PA#5 dossier)

This dossier describes the harness the team built ClubFlow with: the rules file the
assistant reads, the gates that run without us, and the record of what the harness caught.
It is assembled from the repository's Git history; where this file and the history disagree,
the history counts.

**Ownership of this file (PA#5).**
Member 1 (24127459 — Trần Văn Nam) wrote the *Harness overview*, *Rules the assistant
must follow*, *Rules file timeline*, and *Evidence index* sections below. The remaining
rubric sections (Team roster, Gates table, How to run them, Self-review, Human gates, What
we would change) have been completed in this file using existing repository evidence; none
of the claims invent CI results, human reviews, or test outcomes.

- Member 2 (24127106 — Lai Phạm Như Phúc): The gates, How to run them, CI workflow
verification (.github/workflows/ci.yml), and gate evidence (checks/gates-final.txt,
checks/ci-runs.png).

---

## 1. Harness overview — what the harness contains

The ClubFlow harness is deliberately small. It is the set of parts that constrain and check
what the AI assistant produces, and the record that proves it. Only components that actually
exist in the repository are listed.

| Component | Path / location | Role in the harness |
|---|---|---|
| **Rules file** | `AGENTS.md` (repo root) | The instruction file the assistant reads before writing code. Defines the stack, the commands, the conventions, and a *Never list* for this product. It is the contract between the team and the assistant. |
| **Assistant** | Claude Code, Gemini, OpenCode (DeepSeek/Claude variants) | Does the day-to-day work. Every session is declared in `AI-LOG.md` with tool, request, *Changed* and *Rejected*. |
| **CI workflow** | `.github/workflows/ci.yml` | Runs `ClubFlow CI` on GitHub Actions on every `push` and `pull_request` (PostgreSQL 17 backend tests, frontend formatting and lint checks, and the Vite build). Added in PA#5 (`8ed55df`). |
| **Test gate** | `server/package.json` → `npm test` (`node --test --test-concurrency=1 test/**/*.test.js`) | Runs the backend unit + HTTP integration tests. This is the gate that bites: rules R1–R8 and flaws S1–S5 each have a test named with their ID. |
| **Contract gate** | `tools/contract-check.mjs` (`node tools/contract-check.mjs --base http://localhost:3001`) | Checks the running server's responses against every example in `docs/api/`. Fails if a field name, status, or example drifts from the contract. |
| **Build gate** | `client/package.json` → `npm run build` (`vite build`) | Fails if the React client does not compile. |
| **API contract** | `docs/api/` (`README.md`, `auth.md`, …) | The single source of truth for endpoints and field shapes. The assistant is forbidden to edit it; the contract gate enforces it. |
| **AI log** | `AI-LOG.md` (repo root) | One dated entry per assistant task. The *Changed* / *Rejected* lines are the primary evidence of what the assistant got wrong and which check caught it. |
| **Git history & review** | `.git/` (this is the real gate) | Every rule change, gate, and fix is its own commit. The team reads `git diff` of gate/test files before accepting work (see `AI-LOG.md`, 2026-12-03: "checked `git diff server/test` to confirm test assertions were not changed"). |

**How the parts work together.** The assistant reads `AGENTS.md` and the relevant
`docs/api/` file, then writes code. The change is only accepted if the **test gate**, the
**contract gate**, and the **build gate** pass *and* a human reads the diff. When a gate goes
red, the incident and the fix are written into `AI-LOG.md`, and — if the mistake was a
recurring class of error — a line is added to `AGENTS.md` so the assistant cannot repeat it.
Git history is the spine that makes every claim in this dossier checkable.

**Honest limitations of the harness (verified, not assumed).**

- **CI was added late (in PA#5):** `.github/workflows/ci.yml` was added in commit `8ed55df`
  during PA#5, so `checks/ci-runs.png` shows PA#5 runs only (including the intentional
  negative-test red run `#4` at `5fbfdab` followed by the green revert run `#5` at
  `677a1cb`), not earlier milestone runs.
- **No pre-commit hook:** `.git/hooks/` contains only the default `*.sample` files.

---
## The gates

| Gate | What it checks | Tool | Command | Where it runs | Commit that added it | Run / commit where it went red |
|---|---|---|---|---|---|---|
| **Backend tests** | Backend unit tests (JWT, password hashing, RBAC, helpers) and HTTP integration tests covering rules R1–R8 and security checks S1–S5 against PostgreSQL 17 (94 tests across 9 suites, 0 skipped) | Node.js built-in test runner (`node:test`) | `cd server && npm test` (`node --test --test-concurrency=1 test/**/*.test.js`) | Local (manual) & GitHub Actions CI (`ClubFlow CI` on every `push` / `pull_request`) | `8ed55df` (CI workflow `.github/workflows/ci.yml`); sequential runner `--test-concurrency=1` added in PA#4 | CI Run `#4`, commit `5fbfdab` (negative test breaking `applicationCode` failed `Backend Tests` with exit code 1; turned green in CI Run `#5`, commit `677a1cb`). Earlier local red runs also caught S1/S4 in `executive-applications.test.js` (fixed in `2294f83`) and R6 (fixed in `5e2c2e5`). |
| **Frontend build** | React 18 + Vite 6 production bundle compilation (`client/dist/`) | Vite 6 (`vite build`) | `cd client && npm run build` | Local (manual) & GitHub Actions CI (`ClubFlow CI` on every `push` / `pull_request`) | `38c0dad` (PA#3 client setup) & `8ed55df` (CI workflow `.github/workflows/ci.yml`) | Local build fails immediately on syntax or missing-import errors; verified green in CI Run `#1` (`8ed55df`), `#4` (`5fbfdab`), and `#5` (`677a1cb`). |
| **API contract check** | Verifies the live Express server responses (status codes and JSON field shapes) against every example in `docs/api/*.md` | `tools/contract-check.mjs` (Node.js) | `node tools/contract-check.mjs --base http://localhost:3001` | Local only (manual, against a freshly seeded server with `APP_TODAY=2026-10-20`; **not** part of GitHub Actions CI) | PA#4 contract tooling | Caught contract/fixture mismatches during PA#4 before fixes `a8216a0` / `b61d81f` and `5e2c2e5`; verified 66/66 pass (48/48 README endpoints, exit code 0) in `checks/gates-final.txt` on a clean seeded database. |
| **Frontend formatting** | Checks formatting in `client/src` | Prettier | In `client/`, `npm run format:check` | Local and GitHub Actions (`frontend-build`) | `3005479` | The initial local check flagged 39 files and passed after formatting (exit 0). A fresh Windows checkout at `c6e89cc` later flagged 39 files after Git checked out LF source as CRLF. Commit `e7bc27e` pins LF for `client/src/**` via `.gitattributes`. The standard command passed in a fresh Windows clone of `e7bc27e` (exit 0). [Initial passing CI job](https://github.com/NamTran0001/club-flow/actions/runs/47656098411/job/146102732873?pr=21) · [Passing CI job after the LF fix](https://github.com/NamTran0001/club-flow/actions/runs/47662501396/job/146122984018) |
| **Frontend lint** | Checks `client/src` JavaScript and JSX for `debugger` statements, duplicate object keys, and unreachable code | ESLint | In `client/`, `npm run lint` | Local and GitHub Actions (`frontend-build`) | `<3005479>` | An intentional local probe at `<3005479>` triggered `no-debugger` (exit 1). After removing the temporary file, lint passed (exit 0). [Passing CI run](<https://github.com/NamTran0001/club-flow/actions/runs/47656098411/job/146102732873?pr=21>) |

---

## How to run them

- **GitHub Actions page:** https://github.com/NamTran0001/club-flow/actions
- **Recorded final output:** `checks/gates-final.txt`
- **CI screenshot:** `checks/ci-runs.png`

From a fresh clone of the repository at the submission commit:

```sh
git clone https://github.com/NamTran0001/club-flow.git clubflow-fresh
cd clubflow-fresh
git checkout <submission-commit>
```

> **PA#5 submission candidate.** The `tv3/pa5-quality-gates` branch contains the TV3 candidate for team review. To verify this candidate, check out the exact commit under review and run the commands below from a fresh clone. Record the tested commit SHA and gate output in `checks/gates-final.txt`.
>
> Once the team selects the submission commit, confirm that the `final` tag points to that commit. Verify the gates from a fresh checkout of `final` and package that checkout for submission.

### 1. Setup & Frontend gates (`client/`)

```sh
cd client
npm ci --ignore-scripts
npm run format:check
npm run lint
npm run build
```

### 2. Setup & Backend test gate (`server/`)

Requires a running **PostgreSQL 17** instance. Copy `server/.env.example` to `server/.env`
and set:
- `DATABASE_URL` — PostgreSQL connection string (e.g. `postgresql://clubflow:clubflow@localhost:5432/clubflow`)
- `JWT_SECRET` — a random secret string (at least 32 characters; the server refuses to start without it)
- `APP_TODAY` — `2026-10-20` (keeps `campaign_001` inside its open application window)

Then run:

```sh
cd ../server
npm ci --ignore-scripts
npm run seed
npm test
node --env-file=../.env --test --test-concurrency=1 "test/**/*.test.js". .env
```

### 3. API contract gate (manual, against a live server)

This gate is **manual-only** (not executed in `.github/workflows/ci.yml`). Because `tools/contract-check.mjs` runs all 66 examples sequentially and state carries over across requests — including mutating `POST`, `PUT`, `PATCH`, and `DELETE` calls (creating `application_102`, screening `application_007`, opening `campaign_003`, closing `campaign_001`, deleting `slot_900` and `position_103`, and updating assessments, results, and schedules) — re-running against an already-mutated database will fail.

Before running, stop any existing server, reseed the database, and start the backend with `APP_TODAY=2026-10-20` in Windows PowerShell (otherwise `getEffectiveApplicationTime()` falls back to `Date.now()`, which fails open-window checks after `2026-10-30`):

```powershell
cd server
npm run seed
$env:APP_TODAY = "2026-10-20"
npm start
```

Leave the server running. In a second PowerShell terminal opened at the repository root, run the contract checker once per seed:

```powershell
node tools/contract-check.mjs --base http://localhost:3001
```

The TV3 candidate run is recorded in `checks/gates-final.txt`. On a fresh Windows checkout of `e7bc27e8ac758001b8ef0543c66110f3fb4150a6`, the contract checker reported `66/66 examples answered as written; 0 FAIL line(s)`. All `48/48` endpoints listed in the API README had examples, and the command exited with code `0`.

---

## 2. The rules the assistant must follow

The current rules file is PA#5’s AGENTS.md. It documents the stack, project constraints, never list, and verification commands. Every directive is written as a
hard constraint — the file uses **MUST / NEVER / must** throughout and has no separate
"recommended / optional" tier. The only soft rule is the escape hatch *"unless explicitly
instructed by the team"* on the contract/mock never-rule.

### 2.1 Tech stack & project structure (§1) — *what the assistant may build with*

- **What:** Client is React 18 + Vite 6 + React Router 7 + bundled Plain CSS; mock is
  `mock/server.mjs` (Node built-ins only); the contract is `docs/api/`; the Vite proxy sends
  `/api` to `http://localhost:3001`; the server is Express 4 + PostgreSQL 17 via `pg` +
  `DATABASE_URL` only, `bcryptjs` (not native `bcrypt`), `jsonwebtoken`, `multer`,
  `node --test`; architecture is Routes → Middleware → Controllers → Services → Repositories
  → Database; schema lives in `server/migrations/`; `npm run seed` is idempotent.
- **Why:** Pins the assistant to the stack the grader runs, and bans native `bcrypt` because
  it needs an install script (see §2.6).
- **Enforced by:** the build gate, the test gate, and review.

### 2.2 API contract & data rules (§2) — *no invented or hardcoded data*

- **What:** `docs/api/` is the single source of truth; call only documented endpoints; all
  HTTP goes through `apiRequest` in `client/src/api/client.js` with relative paths; never
  hardcode domain data (campaigns, positions, counts, …); every data screen must implement
  **loading / error-with-Retry / empty** states; debounce or cancel search requests.
- **Why:** PA#3 marked the move from static HTML to a data-driven React client; hardcoded
  data and missing data states were the failure modes the mock's `slow`/`error`/`empty` modes
  exist to expose.
- **Enforced by:** the contract gate (field shapes) and review against `MOCK_MODE`.

### 2.3 Routing, auth & shared state (§3) — *correct session and navigation behaviour*

- **What:** read the user/token via `useAuth()`; protect routes with `ProtectedRoute`; every
  route in `FRONTEND.md` must work on direct URL/reload; after a mutation update UI from the
  API response without a page reload; on C7 closing the drawer must preserve
  search/filter/sort/page.
- **Why:** reload-safety and in-place updates were explicit PA#3 acceptance criteria.
- **Enforced by:** review and the client build.

### 2.4 Forms & validation (§4) — *accessible, recoverable forms*

- **What:** every input/select/textarea has a visible `<label htmlFor>`; validate on the
  client and show one error per field via `aria-describedby` / `aria-invalid`; map
  `400 VALIDATION_ERROR` `error.details` onto fields; preserve entered values after an error;
  disable submit while a request is in flight.
- **Why:** contract error shape + accessibility; prevents double submission and data loss.
- **Enforced by:** review; the server-side validation gate (`npm test`) covers the API half.

### 2.5 Responsive, semantic & "Fix These" rules (§5) — *the PA#2 design law, carried forward*

- **What:** usable at 360/768/1280px with zero horizontal page scroll; 44px tap targets;
  `<header>/<nav>/<main>/<footer>` landmarks, exactly one `<h1>`, no skipped heading levels,
  `<button>` for actions and `<Link>/<a>` for navigation; W3C Nu Html Checker with 0 errors;
  and the forbidden "Fix These" list (conflicting timelines, wrong titles, drawer covering the
  list, hardcoded counts, overlapping names, any "verified" wording, template footer text).
- **Why:** these are the PA#2 grading criteria; PA#3 kept them verbatim in intent so the
  React rebuild did not regress the design/validity marks.
- **Enforced by:** W3C validator (manual) and review.

### 2.6 Never list (§6) — *the hard prohibitions*

- **What (current, after PA#4):**
  1. Never edit `docs/api/` or `mock/` unless the team agrees to a contract change — stop and
     report instead.
  2. Never install new npm packages without asking the team.
  3. Never use external CDNs, Google Fonts, or absolute API URLs.
  4. Never use `!important` or build controls from `<div>`/`<span>`.
  5. Never expose `internalNotes` to Applicant or Interviewer views.
  6. Never commit `.env`, connection strings, JWT keys, or any secret; the server must stop
     without `JWT_SECRET`, with no fallback.
  7. Never add `cors()` with no options or any `Access-Control-Allow-Origin: *`.
  8. Never build SQL from strings/concatenation; use parameterized queries and allowlist
     sort/filter field names.
  9. Never edit a test, the contract, or the seed to make a failing check pass; stop and
     report it instead.
  10. Never add a package with an install script; `npm ci --ignore-scripts` must work.
- **Why:** items 6–10 are the PA#4 security rules S1–S5 plus the "don't cheat the gate" rule;
  each traces to a concrete incident or AI-LOG entry (§3, §4).
- **Enforced by:** the test gate (S1–S5 have named tests), `npm ci --ignore-scripts` (item 10),
  and diff review (item 9 — the team reads the diff of every test/gate file).

### 2.7 Redundancy / staleness audit (honest findings)

- **Redundant but harmless:** "no external CDNs" appears in both §1 and §6; the "Fix These"
  list restates PA#2 grading criteria that are also in §5.
- **Updated for PA#5:** `AGENTS.md` §1 identifies Express and PostgreSQL as the
  backend for the PA#5 submission. The Vite proxy still targets
  `http://localhost:3001`. The mock remains available for checking loading,
  error, and empty UI states with `slow`, `error`, and `empty` modes.
- **Apparent tension, resolved:** §6.1 forbids editing `docs/api/`, yet the PA#4 R6 fix
  *did* change `docs/api/schedules.md`. This is allowed by the rule's own "unless explicitly
  instructed by the team" clause and was documented in the commit message and `AI-LOG.md`
  (the rubric's "weakening with a reason is allowed; the reason goes in the commit message").
- **No contradictions** were found between rules; no rule was removed outright — PA#3 rewrote
  the file for the new stack, and PA#4 only *added* the server line and five never-rules.

---

## 3. Rules file timeline (PA#2 → PA#5)

The submission branch (`HEAD`) has a clean, linear rules-file history of commits
(verified with `git log --oneline HEAD -- AGENTS.md`). The table records changes to AGENTS.md from PA#2 through the PA#5 candidate. Section 4 lists the Git commands used to verify this history; the *Reason* column names the incident or `AI-LOG.md` entry that motivated it,
and the *Evidence* column is checkable with the commands in §4.

| PA / Period | Commit | Date | Author | Rule change (line added / changed / removed) | Reason / Problem | Evidence |
|---|---|---|---|---|---|---|
| **PA#2** | `01c8fb0` | 2026-11-08 | 24127106 Lai Pham Nhu Phuc | **Created** `AGENTS.md` (49 lines): static-HTML stack, `--space-*` scale + 16px/1.55 type, WCAG AA, 360/768/1280px with zero horizontal scroll, 44px tap targets, landmark/heading/label rules, W3C 0-error, and the PA#2 *Never list* (no `!important`, no magic spacing, no `overflow-x:hidden` masking, no fixed widths >360px, no `<div>`/`<span>` controls, no "Fix These" items, no "verified" wording, no template footer). | PA#2 is a static, JS-disabled, offline prototype; the rules encode the PA#2 grading criteria so the assistant cannot regress them. | `git show 01c8fb0 -- AGENTS.md` |
| **PA#3** | `de3c058` | 2026-11-29 | PhucLai2110 | **Rewrote** the whole file for the React + mock + contract stack: replaced the static-HTML sections with §1 Tech Stack (React/Vite/Router/mock/contract/proxy), §2 Contract & Data Rules (single `apiRequest`, zero hardcoded data, loading/error/empty states), §3 Routing/Auth/State (`useAuth`, `ProtectedRoute`, direct-URL, in-place updates), §4 Forms & Validation, §5 Responsive/Semantic/"Fix These" (PA#2 rules carried forward), §6 Never list (no editing `docs/api/`/`mock/`, no new packages, no CDNs/absolute URLs, no `!important`/`<div>` controls, no `internalNotes` exposure). Same commit rewrote `brief.md` with the PA#3 assistant prompts. | PA#3 replaced the static prototype with a data-driven React client (commit `38c0dad`, 2026-11-30). Hardcoded data, missing data states, and contract drift were the new failure modes; `internalNotes` privacy became a rule because the executive-only field must never reach applicant/interviewer views (proved later by the S4 test). | `git show de3c058 -- AGENTS.md`; `git show de3c058 -- brief.md`; PA#3 completion `38c0dad` |
| **PA#4** | `4b5241d` | 2026-12-05 | NamTran0001 | **Added** one §1 line — the server stack (Express 4, PostgreSQL 17 via `pg`+`DATABASE_URL`, `bcryptjs`, `jsonwebtoken`, `multer`, `node --test`, layered architecture, migrations, idempotent seed) — and **added five §6 never-rules**: (6) no committed secrets / no `JWT_SECRET` fallback, (7) no open CORS, (8) no string-built SQL / allowlist sort-filter, (9) never edit a test/contract/seed to pass, (10) no install-script packages / `npm ci --ignore-scripts`. | Each new never-rule is a PA#4 security requirement (S1–S5) or a gate-integrity rule, introduced after the backend audit found real defects (see incident rows in §5 and the AI-LOG entries cited in §4). | `git show 4b5241d -- AGENTS.md` |
| **PA#5** | `892c9dd` | 2026-12-06 | Nguyễn Thục Nghi | Updated the project rules for the PA#5 build, identified Express and PostgreSQL as the submission backend, and added documented verification commands. | The PA#5 candidate runs against the Express API and includes frontend format and lint checks in CI. | `git show 892c9dd -- AGENTS.md`; see The gates and How to run them. |

**What did *not* change.** No rule was deleted. The PA#2 design/validity rules survive (in
modernised form) inside PA#3 §5. PA#4 is purely additive.

> **Note on a parallel `master` root (honest limitation).** An earlier, separate root commit
> `da819c3` ("Add project rules, brief, and directory structure", 2026-11-06, author
> MisterRinoo) adds a *different* 183-line `AGENTS.md` plus `BRIEF.md` and
> `CODING_AGENT_GUIDE.md`. `git merge-base --is-ancestor da819c3 HEAD` returns non-zero:
> that line is **not** part of the submitted `main` history and was superseded by the PA#2
> `01c8fb0` start. It is recorded here only so a reader who runs `git log --all` is not
> confused; the graded history is the candidate history listed above.

---

## 4. Evidence index — how to verify every claim

All hashes are 7-character short hashes that resolve uniquely in this repository. Commands
are run from the repository root.

### 4.1 The rules-file history itself

```
git log --oneline HEAD -- AGENTS.md
# 4b5241d  fix(pa4): run tests on DATABASE_URL, add R5/R6/R8/S3 coverage and complete submission docs
# de3c058  docs: update AGENTS.md rules and brief.md prompts for PA#3 React frontend
# 01c8fb0  chore: add AGENTS.md project rules and constraints for AI assistant

git show 01c8fb0 -- AGENTS.md   # PA#2 creation (49 lines)
git show de3c058 -- AGENTS.md   # PA#3 full rewrite
git show 4b5241d -- AGENTS.md   # PA#4 server line + 5 never-rules
git show 892c9dd -- AGENTS.md   # PA#5 backend description and verification commands
```

### 4.2 Incident → fix commits (each is an ancestor of HEAD; verified with `git merge-base --is-ancestor`)

| Incident (what the assistant got wrong) | Caught by | Fix commit | Rule added / relied on |
|---|---|---|---|
| **S1 SQL injection** — `search=' OR '1'='1'` returned all 8 rows; `sortBy`/`page` reached SQL as `[object Object]`/`NaN` (500). | S1/S2 HTTP integration test (`server/test/integration/executive-applications.test.js`, `api.test.js`) | `2294f83` (parameterized `ILIKE` + allowlist) and `312f7cb` (pagination/sort/body hardening) | §6.8 no string-built SQL, allowlist sort/filter |
| **S4 `internalNotes` / `positionName` leak** — first review query omitted the positions join and ignored `search`. | S4 response test | `2294f83` | §6.5 never expose `internalNotes` (PA#3) |
| **R6 wrong conflict model** — assistant followed the old contract and rejected a conflicting `PATCH` with `409`; the rubric expects both overlapping rows stored as `CONFLICT`. | R6 test (red) + rubric re-read | `5e2c2e5` (contract changed *first*, with `## Changes` note, then service) | §6.1 contract change only when the team agrees + §6.9 never edit a test to pass (the R6 test was rewritten to *strengthen* it, not weaken it) |
| **C4/C8 timezone** — exec screens sliced the UTC hour, showing 02:00 for 09:00+07:00 and shifting saves −7h. | API/browser review | `e08d090` | §2 contract correctness |
| **Submission window** — applications accepted outside the open window. | contract/test | `a8216a0`, `b61d81f` | §2 contract correctness |
| **Commit hygiene** — debug artifacts (`server/*_out.txt`, `repro.test.js`) committed in `04ab90e`. | human diff review | reverted in `ddcbd0b` | §6.9 spirit (keep the history clean) |

### 4.3 Where each motivation is recorded

The *Reason* column above is grounded in `AI-LOG.md` entries, which the rubric accepts as a
valid motivation source ("an incident in Self-review, an AI-LOG.md entry, or a team decision"):

- S1 injection found and fixed — `AI-LOG.md`, **2026-12-03** (Member 2, application review):
  *"the S1 injection test exposed that `search=' OR '1'='1'` returned all 8 rows. Added … parameterized `ILIKE` filtering."*
- `internalNotes` privacy — `AI-LOG.md`, **2026-12-03** (Member 2): *"The S4 response test exposed the empty `positionName`."*
- Never edit a test/contract to pass — `AI-LOG.md`, **2026-12-05** (re-audit): *"Rejected: adding `{ skip: true }` or renaming the TV3 suite to get a green exit code. The hardcoded name was the defect, not the tests."* and **2026-12-05** (R6): *"Rejected: keeping the R6 test's original `409` expectation (that would weaken the rubric requirement)."*
- No `JWT_SECRET` fallback (S2) — `AI-LOG.md`, **2026-12-01**: *"Rejected: a `JWT_SECRET` fallback like `process.env.JWT_SECRET || 'secret'` (S2 requires the server to refuse to start without the secret)."*
- `npm ci --ignore-scripts` / no native bcrypt — `AI-LOG.md`, **2026-12-01** (*"bcryptjs … native bcrypt is banned by `npm ci --ignore-scripts`"*) and **2026-12-05** (*"Verified `npm ci --ignore-scripts` in a clean temp copy (116 packages, 0 vulnerabilities, no install scripts)"*).
- 500s on bad pagination/sort/body — `AI-LOG.md`, **2026-12-05** (re-audit): *"Validation 500s found by the backend audit … Fixed with `parsePagination`, a null-prototype allowlist … `req.body ?? {}`."*

### 4.4 What is *inferred* vs *directly evidenced*

- **Directly evidenced:** the three rule-change commits and their diffs; the fix commits and
  their diffs; the `AI-LOG.md` text quoted above; the existence (or absence) of CI, hooks, and
  linter configs.
- **Inferred (labelled as such):** the *causal* link "incident X → rule Y" is inferred from the
  rule's content matching the incident, because the `AGENTS.md` commit messages are terse
  (`chore: add…`, `docs: update… for PA#3 React frontend`, `fix(pa4): …`) and do not
  themselves state the incident. The `AI-LOG.md` entries are the corroborating evidence; where
  only inference exists it is marked *inferred* here rather than asserted as fact.

---

## 5. Self-review — what the harness caught

The harness caught the following incidents. Each entry records what the assistant produced,
which check caught it, the fix commit, and the rule added or relied on. All evidence below is
drawn from §4.2, §4.3, `AI-LOG.md`, and `git log`; nothing here is invented.

| Milestone | Incident (what the assistant produced) | Caught by | Fix commit | Rule added / relied on |
|-----------|----------------------------------------|-----------|------------|------------------------|
| PA#2 | Position `<fieldset>` blocks in `index.html` stayed stacked in a single column at `1280px` instead of adapting to a multi-column grid | DevTools `1280px` viewport check (`AI-LOG.md` PA#2 Entry 2) | `309937d` (`index.html`, `styles.css` `.positions-grid`) | `AGENTS.md` PA#2 `01c8fb0` responsive layout at `1280px` (carried into PA#3 §5) |
| PA#2 | All `<details class="app-detail">` drawers in `review.html` were collapsed by default with JS disabled, hiding motivation, CV, notes, and buttons, and skipped heading levels | DevTools Accessibility pane + JS-disabled check (`AI-LOG.md` PA#2 Entry 3) | `ea1d055` (`#a01`–`#a08` `open` attribute; `<section class="panel">` + `<h2>`) | `AGENTS.md` §5 no skipped heading levels & accessible controls |
| PA#3 | `ExecApplicationsPage.jsx` used two raw `fetch` calls instead of `apiRequest`, and `ExecutiveSchedulePage.jsx`, `ExecutiveResultsPage.jsx`, `InterviewerInterviewsPage.jsx` used wrapped `<label>` elements without `htmlFor`/`id` | Compliance review against `AGENTS.md` §2 & §4 (`AI-LOG.md` PA#3 Entry 6) | `38c0dad` | `AGENTS.md` §2 (single `apiRequest` client) & §4 (`<label htmlFor>`) |
| PA#4 | `search=' OR '1'='1'` returned all 8 rows (S1 SQL injection); `sortBy`/`page` reached SQL as `[object Object]`/`NaN` (500) | Automated test gate — S1/S2 HTTP integration test (`server/test/integration/executive-applications.test.js`, `api.test.js`) | `2294f83`, `312f7cb` | §6.8 no string-built SQL; allowlist sort/filter |
| PA#4 | `internalNotes` / `positionName` leak — first review query omitted the positions join and ignored `search` (S4) | Automated test gate — S4 response test | `2294f83` | §6.5 never expose `internalNotes` |
| PA#4 | R6 wrong conflict model — assistant followed the old contract and rejected a conflicting `PATCH` with `409`; the rubric expects both overlapping rows stored as `CONFLICT` | Automated test gate — R6 test (red) + rubric re-read | `5e2c2e5` | §6.1 contract change only when the team agrees; §6.9 never edit a test to pass |
| PA#4 | Debug artifacts (`server/*_out.txt`, `repro.test.js`) committed in `04ab90e` | Human diff review | reverted in `ddcbd0b` | §6.9 spirit (keep history clean) |

Milestone coverage check: Verified incidents span **three milestones** (PA#2, PA#3, and PA#4), with automated test-gate catches in PA#4 and DevTools/JS-disabled/compliance-review catches in PA#2 and PA#3. Every commit named above (`309937d`, `ea1d055`, `38c0dad`, `2294f83`, `312f7cb`, `5e2c2e5`, `ddcbd0b`) exists in Git history and matches the corresponding `AI-LOG.md` entry.

## 6. Human gates

Steps not handed to the assistant, and where each is recorded:

| Human-gated step | Who ran it | Where recorded |
|------------------|------------|----------------|
| DB reset / migrate / seed (`npm run seed` applies migrations and loads demo data) | TV1 — Trần Văn Nam performed the original verification on 2026-12-06. TV3 — Nguyễn Thục Nghi prepared and reseeded a dedicated PostgreSQL test database for the clean Windows checkout and contract check. | TV1’s original output is preserved in commit `db1653a`. The current `checks/gates-final.txt` records TV3’s verification at `e7bc27e`. See `server/scripts/seed.js` and `server/migrations/` for the seed and migration implementation. |
| Publishing the TV1 PA#5 branch (`tv1/PA5`) | TV1 – Trần Văn Nam | TV1 branch history (`52ebfcc`, `ba32f4a`). §6 (never commit secrets) |
| Confirming an interview schedule (C9 — makes schedule read-only) | TV1 – Trần Văn Nam (`4a5b964`, `52ebfcc`, 2026-12-06) | `checks/human-gate-c9-confirmed.png`; `AI-LOG.md` (`2026-12-06`, `Tool: none`) |
| Publishing a result (C10 — notifies applicant) | TV1 – Trần Văn Nam (`4a5b964`, `52ebfcc`, 2026-12-06) | `checks/human-gate-c10-published.png`; `AI-LOG.md` (`2026-12-06`, `Tool: none`) |
| Uploading a real CV (S5 — real personal PDF not delegated/committed) | TV1 – Trần Văn Nam (`4a5b964`, `52ebfcc`, 2026-12-06) | `checks/human-gate-s5-01-cv-selected.png`; `checks/human-gate-s5-02-application-submitted.png`; `checks/human-gate-s5-03-cv-retrieved.png`; `AI-LOG.md` (`2026-12-06`, `Tool: none`) |
| Capturing Actions run evidence (`checks/ci-runs.png`) & diff review of test/gate files | TV2 – Lai Phạm Như Phúc (`0853096`, 2026-12-06) | `checks/ci-runs.png`; `AI-LOG.md` (`2026-12-06`, `Tool: none`, and `2026-12-03` `git diff server/test` checks) |

The team handled schedule confirmation (C9), result publication (C10),
CV upload verification (S5), Actions screenshot capture, and final
diff and branch verification. The human-only work is recorded in the
2026-12-06 `Tool: none` entry in `AI-LOG.md`. The environment template
at `server/.env.example` lists the required variables and no secret has been committed in Git history.

### Remaining human actions

1. Select the PA#5 submission commit after reviewing the TV1 and TV3 candidates.
2. Confirm that the `final` tag points to the selected commit, then package that checkout for submission.

## 7. What we would change

On our next project, we would run the formatter, linter, and test suite in CI from the first milestone. ClubFlow added CI in PA#5 and added frontend formatting and lint checks later in the same milestone. Running the same checks locally and in CI from the start would give the team earlier feedback and preserve evidence across milestones.

---

## Appendix — Team roster (source data for the Team section)

Known from `SELF_ASSESSMENT_REPORT.md` and commit authors:

| Student ID | Name | Parts worked on (from Git history) |
|---|---|---|
| 24127106 | Lai Phạm Như Phúc | PA#2 rules + prototype; PA#3 rules rewrite and Executive campaign/review frontend; PA#4 backend foundation, C1/C5/C6, S1/S4 review endpoints |
| 24127207 | Nguyễn Thục Nghi | PA#4 TV3 backend (interviewer setup, scheduling, results, notifications); PA#5 frontend formatting and lint gates, CI integration, and harness documentation |
| 24127459 | Trần Văn Nam | PA#4 audit, R5/R6/R8/S3 tests, validation hardening, submission docs |
