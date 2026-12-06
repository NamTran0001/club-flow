# ClubFlow PA#5 — Project Rules for AI Assistants (`AGENTS.md`)

## 1. Tech Stack & Project Structure
- **Client (`client/`):** React 18 (`^18.3.1`), Vite 6 (`^6.0.0`), React Router (`react-router-dom ^7.18.7` with `BrowserRouter`), and bundled Plain CSS (continuing the PA#2 design system).
- **Server (`server/`):** The PA#5 submission runs against the Express 4 API backed by PostgreSQL 17. The server connects through `pg` using `DATABASE_URL`. Schema changes go through migrations in `server/migrations/`. `bcryptjs` (not native `bcrypt`), `jsonwebtoken`, `multer`; `node --test` for tests. Routes → Middleware → Controllers → Services → Repositories → Database. Schema in `server/migrations/`; `npm run seed` is idempotent.
- **Mock API (`mock/`):** `mock/server.mjs` and `mock/data/` using Node.js built-in modules only (`PORT=3001`, `MOCK_MODE=normal|slow|error|empty`).
- **API Contract (`docs/api/`):** Authoritative specification (`README.md`, `auth.md`, `campaigns.md`, `applications.md`, `interviewers.md`, `schedules.md`, `assessments.md`, `results.md`, `notifications.md`).
- **Proxy:** `client/vite.config.js` proxies `/api` to `http://localhost:3001` in both `server.proxy` and `preview.proxy`.

## 2. API Contract & Data Rules
- **Contract-first:** `docs/api/` is the single source of truth. Call ONLY endpoints documented in `docs/api/`.
- **Single API client:** All HTTP requests MUST go through `apiRequest` in `client/src/api/client.js` using relative paths (e.g., `/campaigns`, `/applications`) — never hardcode `http://localhost:3001` or call raw `fetch` directly inside components.
- **Zero hardcoded data:** Never hardcode campaigns, positions, applications, statistics, interviewers, rooms, slots, or schedules in React components. Every displayed value and count must come from the API response.
- **Required data states:** Every screen or panel that fetches data MUST implement:
  1. **Loading state** (visible indicator while waiting, tested in `MOCK_MODE=slow`).
  2. **Error state** with a working **Retry** button that re-fetches without reloading the page (tested in `MOCK_MODE=error`).
  3. **Empty state** showing a clear message and `0` counts, never a blank area or crash (tested in `MOCK_MODE=empty`).
- **Request hygiene:** Fetch once per resource needed; debounce or cancel search requests so typing does not spam the mock.

## 3. Routing, Auth & Shared State
- **Auth context:** Always read the signed-in user and token via `useAuth()` from `client/src/auth/AuthContext.jsx` and protect routes with `ProtectedRoute` from `client/src/auth/ProtectedRoute.jsx`.
- **Direct route access:** Every route listed in `FRONTEND.md` must work when opened directly by URL or after a browser reload (never rely solely on router state passed from a previous click).
- **In-place updates:** After mutations (saving drafts, publishing, shortlisting/rejecting, updating interview setup), update UI state from the API response without reloading the page. On Application Review (C7), closing the detail drawer must preserve active search/filter/sort/page state.

## 4. Forms & Validation
- Every input, select, and textarea must have a visible `<label htmlFor="...">`.
- Validate required fields and contract limits on the client before submitting; show one error message per field next to that field (associated via `aria-describedby` / `aria-invalid`).
- Map `400 VALIDATION_ERROR` `error.details` from the API onto the matching form fields.
- Preserve all user-entered values after a validation or server error.
- Disable the submit button while a request is in flight to prevent double submission.

## 5. Responsive, Semantic & "Fix These" Rules (from PA#2)
- **Viewports:** Usable at `360px`, `768px`, and `1280px` with zero horizontal page scroll (`document.documentElement.scrollWidth <= document.documentElement.clientWidth`). Wide tables must scroll inside a `.table-scroll` wrapper.
- **Tap targets:** Standalone buttons and links must be at least `44px` tall at `360px`.
- **Semantics & Validity:** Use `<header>`, `<nav>`, `<main>`, and `<footer>`, exactly one `<h1>` per screen, no skipped heading levels, `<button>` for actions, and `<Link>` / `<a href>` for navigation. Rendered HTML must pass W3C Nu Html Checker with 0 errors.
- **Fix These list (strictly forbidden):**
  - Conflicting timelines across screens (keep one consistent timeline from the API).
  - Wrong page titles (each screen must show its own accurate title).
  - Review drawer covering the application list (both must stay readable at every width).
  - Hardcoded counts that do not match the table rows.
  - Overlapping applicant and interviewer names.
  - Any mention of "verified" student credentials/attachments.
  - Template footer text (`© 2025 ClubFlow`, Privacy Policy, Terms of Service, Support Center).

## 6. Never List
- **NEVER** edit any file inside `docs/api/` or `mock/` unless explicitly instructed by the team. If an endpoint or field appears to be missing, STOP and report it instead of changing the contract or mock.
- **NEVER** install new npm packages (`package.json`) without asking the team first.
- **NEVER** use external CDNs, Google Fonts, or absolute API URLs (`http://localhost:3001/...`).
- **NEVER** use `!important` in CSS or build interactive controls out of `<div>` / `<span>`.
- **NEVER** expose `internalNotes` to Applicant or Interviewer views.
- **NEVER** commit `.env`, connection strings, JWT keys, or any other secret; the server must stop without `JWT_SECRET`, with no fallback.
- **NEVER** add `cors()` with no options or any `Access-Control-Allow-Origin: *`.
- **NEVER** build SQL from strings or concatenation; use parameterized queries and allowlist sort/filter field names.
- **NEVER** edit a test, the contract, or the seed to make a failing check pass; stop and report it instead.
- **NEVER** add a package with an install script; `npm ci --ignore-scripts` must work.

## 7. Verification commands

- In `client/`, run `npm ci --ignore-scripts`, then
  `npm run format:check`, `npm run lint`, and `npm run build`.
- In `server/`, install dependencies and prepare the test database
  using `HARNESS.md`, then run `npm test`.
- From the repository root, run
  `node tools/contract-check.mjs --base http://localhost:3001`
  against a freshly seeded server as documented in `HARNESS.md`.
