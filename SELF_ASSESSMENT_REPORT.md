# Self-Assessment Report (SELF_ASSESSMENT_REPORT.md)

## Team Information
- **Course:** CSC13008 — Web Application Development (24KTPM1)
- **Milestone:** PA#3 — Front end in React (ClubFlow)
- **Team Members:**
  - Lai Phạm Như Phúc — `24127106`
  - Nguyễn Thục Nghi — `24127207`
  - Trần Văn Nam — `24127459`
- **Self-Assessed Total Score:** **85 / 100**

---

| # | Criterion | Max Points | Claimed Points | Status | Evidence (Files, Routes, Contract Examples, Commits) |
| :-: | :--- | :-: | :-: | :--- | :--- |
| 1 | **The whole main flow** | 25 | **21** | VERIFIED VIA API + CODE | All C1–C11 screens exist in `client/src/pages/` and are wired to the contract: `PublicCampaignsPage` (C1), `SignInPage`/`SessionPages` (C2), `ExecCampaignPage` (C3, incl. new **Close Campaign** action), `ExecInterviewSetupPage` (C4), `ApplicationSubmissionPage` (C5), `MyApplicationsPage` (C6), `ExecApplicationsPage` (C7), `ExecutiveSchedulePage` (C8–C9), `InterviewerInterviewsPage` (C10), `ExecutiveResultsPage` (C11). Full chain **C8→C9→C10→C11→Applicant** verified end-to-end against the mock via the documented endpoints (reject A06/A08 → assign A05 → Close 200 CLOSED → Confirm 200 CONFIRMED → interviewer completes + submits assessment → Executive records + publishes → applicant sees PASS + `RESULT_PUBLISHED`). A01/A02 stay independent (`ExecApplicationsPage.jsx:143` updates only `row.id === updated.id`). `contract-check.mjs` 66/66 on a fresh mock; `npm run build` passes. NOT VERIFIED: click-through browser walk of C1–C9 at 360/768/1280px. |
| 2 | **Routing, sign-in and shared state** | 10 | **8** | CODE-VERIFIED | `BrowserRouter` in `client/src/App.jsx`; `AuthContext` (`useAuth`) + `ProtectedRoute` guard role routes; token sent as `Authorization: Bearer` via `apiRequest`; role-based nav in `AppLayout`; `*` → not-found (`SessionPages`). Direct-open/reload and sign-out redirect verified by code inspection, not a browser run. |
| 3 | **Data from the API: loading, errors, empty lists** | 10 | **8** | VERIFIED VIA API + CODE | `LoadingState`/`ErrorState`(Retry)/`EmptyState` used in every data page (ExecApplications 6, ExecCampaign 5, ExecInterviewSetup 5, Results 4, Schedule 4, Interviewer 4). `MOCK_MODE=slow` (~2.1s delay), `error` (500 + Retry path), `empty` (all counts 0) verified against the mock. Search is debounced 300ms + `AbortController` (`ExecApplicationsPage.jsx:47,107`). |
| 4 | **Forms** | 10 | **8** | CODE-VERIFIED | Visible `<label htmlFor>` on inputs; client validation in `client/src/apply/validation.js`; submit disabled while in flight; `400 VALIDATION_ERROR` `error.details` mapped to fields; values preserved on error. Full browser form walk not performed. |
| 5 | **The contract and the mock** | 15 | **14** | TESTED | `docs/api/` authoritative (README + per-resource files, fields/limits/errors/examples). Mock uses only Node built-ins with four modes. `contract-check.mjs` **66/66, 0 FAIL, 48/48 endpoints** on a fresh mock (re-verified this session). `## Changes` entries present on all 9 contract/resource files including `results.md` (entry for commit `f404ab4`, 2026-11-29, aligning result examples to `application_101`/`studentB`). `requirements.md` is a requirements analysis document, not an endpoint contract, and was last changed in the initial contract commit `022700b` (before front-end code), so no `## Changes` entry is needed there. |
| 6 | **Responsive, semantic, valid** | 5 | **5** | CODE-VERIFIED | Landmarks `<header>/<nav>/<main>/<footer>` in `AppLayout`; one `<h1>` rendered per screen (multiple branches are mutually exclusive); `.table-scroll` wrapper on the wide table AND on schedule entries (`ExecutiveSchedulePage.jsx`); `select` elements now have `min-height:44px` in `styles.css` (tap targets at 360px); `TaskState` error states use `role="alert"` with `aria-labelledby`; 0 `!important`; clean footer (no template text); no "verified" text. W3C Nu checker not run (no browser/validator in environment). |
| 7 | **The brief and the rules file** | 10 | **9** | IMPLEMENTED | `brief.md` holds the PA#3 prompts in order, points at `docs/api/`, states constraints (contract-only endpoints, relative `/api`, no `docs/api`/`mock` edits, data states, no new deps) and how done is checked. `AGENTS.md` records the React stack + never list. |
| 8 | **AI-LOG.md** | 10 | **8** | IMPLEMENTED | `AI-LOG.md` keeps PA#2 entries and adds `## PA#3` entries with Tool/Request/Changed/Rejected, including what the assistant got wrong and what was rejected. |
| 9 | **Commit history** | 5 | **3** | PARTIAL | `.git/` present with PA#2 history; PA#3 changes (mock seed, frontend fixes, new Close Campaign action, docs) are **not yet committed**. |
| **Total** | | **100** | **85** | | |

---

## What We Did Not Manage

- Browser click-through of the full C1–C11 flow at 360/768/1280px (opened directly and after reload). The C8→C9→C10→C11 chain and all C1–C7 endpoints were verified against the mock via the documented HTTP endpoints, and the build + contract-check pass, but not via on-screen clicks.
- W3C Nu Html Checker on the rendered DOM of each main screen.
- Measured horizontal-scroll/tap-target checks at the three widths in a real browser.
- Committing the PA#3 changes (mock seed fix, frontend compliance fixes, new Close Campaign action, documentation) — the working tree has uncommitted modifications.

## Honest Limitations

- The claimed 85/100 is evidence-based: `npm run build` passes (72 modules), `contract-check.mjs` 66/66 with 0 FAIL (48/48 endpoints), the full C8→C9→C10→C11 chain verified via HTTP against the mock, and code inspection confirms states/labels/semantics/responsive CSS across all C1–C11 pages. Code improvements this session: `select` tap targets ≥44px (`styles.css`), schedule entries in `.table-scroll` (`ExecutiveSchedulePage.jsx`), `TaskState` error states with `role="alert"` + `aria-labelledby` (`TaskState.jsx`, 3 callers). `docs/api/results.md` `## Changes` entry for commit `f404ab4` added previously. Points are withheld where only a browser run (criteria 1–4, 6) or committed history (criterion 9) can earn full marks.
- Strongest: criterion 5 (contract and mock) — 66/66 examples answered as written; all `## Changes` sections present.
- Weakest: criteria 6 (W3C Nu validation and real-browser width measurement not performed — no browser/validator available in this environment) and 9 (PA#3 changes uncommitted in working tree).