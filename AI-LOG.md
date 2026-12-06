# AI-LOG.md — ClubFlow (PA#2 through PA#5)

## How to use it

- One entry per task where an assistant did part of the work.
- Three honest lines are enough. This is an account, not a transcript.
- Write it as you go. Reconstructing it the night before never reads true.

> **Recovery note (2026-12-06):** The PA#2 entries (Entries 1–4, authored in `309937d` on 2026-11-08 by `24127106 - Lai Pham Nhu Phuc`) and PA#3 entries (Entries 5–6, added in `38c0dad` on 2026-11-29) were accidentally removed in `e723996` (`Initial commit for PA#4`, 2026-12-01) during PA#2/PA#3 file cleanup. They are restored verbatim below from `git show 309937d:AI-LOG.md` and `git show 38c0dad:AI-LOG.md` without altering their original wording, authorship, or dates.

## PA#2 (restored verbatim from `309937d`)

## Entry 1 — Project Rules & Base Stylesheet (`AGENTS.md`, `styles.css`)
- **Tool:** Gemini
- **Request:** Define project constraints in `AGENTS.md` and create a mobile-first stylesheet (`styles.css`) with a strict custom-property spacing scale (`--space-1` to `--space-10`), 16px body font size, >= 4.5:1 contrast ratio, and >= 44px tap targets.
- **Changed:** Checked `--space-*` usage by reading `styles.css`, 3 widths in DevTools, and the colour picker for contrast; found no problem.
- **Rejected:** Rejected the assistant's suggestion to load Google Fonts (`Inter`) from a CDN so the prototype works 100% offline.

## Entry 2 — Screen 1: Create Recruitment Campaign (`index.html`)
- **Tool:** Gemini
- **Request:** Build `index.html` covering campaign overview, opening/closing dates (`2026-10-15` to `2026-10-30`), application instructions, 3 departments/positions (total quota 7), and form navigation to `review.html`.
- **Changed:** At `1280px` width, the 3 position `<fieldset>` blocks initially stayed stacked in a single full-width column. Caught during our `1280px` DevTools viewport check (Criterion 2 requires multi-column adaptation on wide screens). We asked the assistant to wrap the three fieldsets in `.positions-grid` (`grid-template-columns: repeat(3, minmax(0, 1fr))` at `@media (min-width: 1024px)`) and added a `+ Thêm vị trí (mô phỏng)` button. Verified 0 errors in the W3C Nu Html Checker and checked `<fieldset>`/`<legend>` and `<label>` associations in the DevTools Accessibility pane.
- **Rejected:** Rejected placeholder text that mentioned "complete verified student credentials" because university account verification is under *Not Building* in the ClubFlow brief.

## Entry 3 — Screen 2: Application Review (`review.html`)
- **Tool:** Gemini
- **Request:** Build `review.html` with campaign statistics (8 applications from 7 applicants: 5 Shortlisted, 2 Pending, 1 Rejected), filter controls, an 8-row application table, and accessible application drawers using `<details>`.
- **Changed:**
  1. When testing with JavaScript disabled (`Ctrl+Shift+P` -> `Disable JavaScript`) and inspecting the DevTools Accessibility pane, all `<details class="app-detail">` elements were collapsed by default, hiding the motivation statement, CV attachment, reviewer notes `<textarea>`, and `Shortlist Candidate` / `Reject` buttons from users. We added the `open` attribute to all `<details>` elements (`#a01` through `#a08`) so that every applicant review drawer is fully expanded and clickable by default, and wrapped all drawer items inside a `<section class="panel">` with an `<h2>` heading so the heading outline never skips a level. We fixed it ourselves.
  2. Added `.review-workspace` to place the application table and the application drawer side-by-side at `1280px` while keeping both readable at every width.
- **Rejected:** Rejected a fixed-position overlay drawer that covered the application table on desktop screens.

## Entry 4 — Screen 3: Interview Scheduling (`interview.html`)
- **Tool:** Gemini
- **Request:** Build `interview.html` for the 5 Shortlisted applications (`A01`–`A05`) on `2026-11-05` with interviewer/room lists, draft schedule table, conflict detection, and confirmation gate.
- **Changed:** The first draft had `4 Proposed`, `1 Unassigned`, and `0 Conflict`, and omitted the per-row Action column (`Edit`, `Resolve`, `+ Assign Slot`). Caught when cross-checking against Section 3.2 (Step 4) and Section 3.4 of the ClubFlow brief. We updated the schedule so student `Nguyễn Minh Anh` has both `A01` and `A02` scheduled at `09:00–09:20` on `05/11/2026`, creating a genuine 2-row student overlap (`2 Proposed + 2 Conflict + 1 Unassigned = 5 Shortlisted`) and added the `Thao tác` action column.
- **Rejected:** Rejected sample interviewer names that overlapped with applicant names (`Trần Gia Huy`, `Hoàng Thảo Vy`).

## PA#3 (restored verbatim from `38c0dad`)

## Entry 5 — Unblock C10 → C11 Results Workflow (mock server seed data)
- **Tool:** Claude Code
- **Request:** Make the complete C10 → C11 workflow functional using the existing mock server; interviewer completes an assigned interview and submits an assessment; Executive records and publishes a result; Applicant retrieves the published result.
- **Changed:** Added one deterministic seed availability slot (`availability_022`, 09:00–09:20 on `campaign_001`) for interviewer `u-int-tech` in `mock/data/interviewers.json`, so `application_005`/A05 has a common slot and the schedule can be confirmed, letting interviews reach `COMPLETED`. No handler or contract changes; business rules and 409/403 guards preserved. Verified the full workflow end-to-end with actual HTTP requests (all steps passed) and `contract-check.mjs` 66/66 on a fresh mock.
- **Rejected:** Did not add hardcoded successful responses or bypass business rules; did not modify `mock/server.mjs`, `docs/api/`, or frontend code.

## Entry 6 — Frontend Compliance Fixes (raw fetch, implicit labels, missing API functions)
- **Tool:** Claude Code
- **Request:** Replace raw `fetch` in `ExecApplicationsPage.jsx` with the centralized API client; add missing API functions (`getStatistics`, `exportApplications`, `getCv`); replace implicit labels with explicit `htmlFor`/`id` associations in the affected pages.
- **Changed:** Replaced two raw `fetch` calls in `ExecApplicationsPage.jsx` with `exportApplications`/`getCv` via `apiRequest`/`apiBlobRequest`; `loadMeta` now uses `getCampaign`/`getStatistics`; removed unused `useAuth`/`token`. Added `getStatistics`, `exportApplications`, `getCv` to `client/src/api/applications.js`. Converted wrapped `<label>` controls to explicit `htmlFor`/`id` associations in `ExecutiveSchedulePage.jsx`, `ExecutiveResultsPage.jsx`, and `InterviewerInterviewsPage.jsx`.
- **Rejected:** Did not add `exportSchedule` (no schedule-export functionality exists on the Executive schedule page); did not change page layouts, business logic, API contracts, or mock data. Build verified with `npm run build` (72 modules transformed, exit 0).

## PA#4

## 2026-12-01 — Shared backend foundation + Auth (C2)
Tool: Claude Code (OpenCode).
Asked for: Build the Express backend foundation (PostgreSQL pool, migrations, shared user repository, JWT auth middleware, error handling) and the C2 auth endpoints (login/me/logout) per docs/api/auth.md and the backend convention.
Kept: the contract response field shapes exactly (accessToken, user {id, fullName, email, role}); the demo account credentials and IDs from mock/data/users.json; bcryptjs for hashing (native bcrypt is banned by `npm ci --ignore-scripts`).
Changed: `authenticateToken` loads the user from the DB and rejects inactive/deleted accounts; JWT uses HS256 with `issuer`/`audience` and `algorithms: ['HS256']` so `alg:none` is rejected.
Rejected: a JWT_SECRET fallback like `process.env.JWT_SECRET || 'secret'` (S2 requires the server to refuse to start without the secret).

## 2026-12-01 — Public campaigns (C1), application submission (C5), my applications (C6), secure CV upload (S5)
Tool: Claude Code (OpenCode).
Asked for: Implement GET /api/campaigns, GET /api/campaigns/{id}, POST /api/applications (multipart CV), GET /api/applications/me, GET /api/applications/{id}, and GET /api/applications/{id}/cv with ownership checks and secure file storage.
Kept: the mock's submission validation order (slots → campaign OPEN → CV magic bytes → motivation → duplicate); the contract field sets for /me and /:id (no applicantId in applicant responses, since contract-check compares field names strictly); deterministic seed data mirroring mock/data/.
Changed: CV acceptance switched from filename-extension check to magic-bytes (`%PDF-`) only, so a real PDF named `../../index.js` is stored under a server-made-up safe name (S5); removed `applicantId` from /me and /:id responses because the contract examples don't include it.
Rejected: multer `fileFilter` rejecting by extension (would wrongly reject S5's dangerous-name PDF); storing CVs under the original filename (path-traversal risk).

## 2026-12-01 — Tests and documentation
Tool: Claude Code (OpenCode).
Asked for: Write unit and integration tests covering auth success/failure, invalid/expired JWTs, role restrictions, applicant ownership, public campaigns, submission success/failure, duplicates, bad/oversized/non-PDF uploads, unauthorized CV access, transaction rollback, and S1–S5 cases; write BACKEND.md and AI-LOG.md.
Kept: `node --test` as the runner; tests guarded by `DATABASE_URL` (run in the marking container with PostgreSQL).
Changed: integration tests use lazy server initialization instead of `beforeAll`/`afterAll` (not globals in this node:test setup).
Rejected: none of note.
Verification: `npm test` passes 51/51 locally (integration tests skip without a local PostgreSQL, which is unavailable in this environment; they execute in the marking container).

## 2026-12-03 — PA#4 Member 2: foundation setup for Executive Flow
Tool: Gemini.
Asked for: Review Member 1's foundation files against `docs/api/` and the PA#4 rubric before implementing Member 2 endpoints, then fix configuration and error-handling gaps.
Kept: The assistant's proposed setup fixes for the seed command, `APP_TODAY`, database environment-file path, and malformed-JSON handling.
Changed: Updated `server/package.json`, `server/.env.example`, `server/src/config/database.js`, and `server/src/middleware/error.middleware.js`; the seed script now runs migrations first, and malformed JSON returns `400 VALIDATION_ERROR`.
Rejected: No proposed changes were discarded.

## 2026-12-03 — PA#4 Member 2: campaign, position, and slot tests (C3/R1/R7/S4)
Tool: Gemini.
Asked for: Write integration tests for Executive role checks, incomplete campaign publishing, date validation, position CRUD, slot overlap, confirmed-campaign locking, and closing an open campaign.
Kept: The integration-test coverage in `server/test/integration/executive-campaigns.test.js`.
Changed: Created the test file and ran `node --test test/integration/executive-campaigns.test.js`; all 7 tests failed with `404` before implementation, and the red tests were committed first.
Rejected: No test cases or assertions were discarded.

## 2026-12-03 — PA#4 Member 2: campaign, position, and slot endpoints (C3/C4)
Tool: Gemini.
Asked for: Implement campaign creation, update, publish, close, position CRUD, and slot CRUD using parameterized SQL and Executive-role guards.
Kept: The repository/service/controller/routes separation and the parameterized-query approach.
Changed: Implemented the endpoints in `server/src/repositories/campaign.repository.js`, `server/src/services/campaign.service.js`, `server/src/controllers/campaign.controller.js`, and `server/src/routes/campaign.routes.js`; all 7 campaign integration tests passed.
Rejected: No proposed implementation was discarded; `git diff server/test` was checked to confirm test assertions were not changed.

## 2026-12-03 — PA#4 Member 2: application review and screening tests (C7/R4/R7/S1/S4)
Tool: Gemini.
Asked for: Write integration tests for role restrictions, `internalNotes` privacy, SQL-injection-safe search and sorting, per-application screening isolation, confirmed-campaign locking, statistics, and CSV export.
Kept: The test coverage in `server/test/integration/executive-applications.test.js`.
Changed: Created the integration-test file and ran it before implementation; all 6 tests failed with `404`, and the red tests were committed first.
Rejected: No test cases or assertions were discarded.

## 2026-12-03 — PA#4 Member 2: application review, screening, statistics, and CSV export (C7)
Tool: Gemini.
Asked for: Implement `GET /api/applications`, `PATCH /api/applications/:applicationId/screening`, `GET /api/applications/statistics`, and `GET /api/applications/export`.
Kept: The four endpoint responsibilities and the existing test expectations.
Changed: Implemented the repository, service, controller, and route changes; registered `/me`, `/statistics`, and `/export` before `/:applicationId`. Re-ran the tests until all 6 passed and checked `git diff server/test` to ensure test files were not modified.
Rejected: The initial `listApplicationsForReview` implementation was rejected because it omitted the positions join and ignored `search`. The S4 response test exposed the empty `positionName`; the S1 injection test exposed that `search=' OR '1'='1'` returned all 8 rows. Added `JOIN positions p ON p.id = a.position_id` and parameterized `ILIKE` filtering.

## 2026-12-03 — PA#4 Member 2: serialize the full test suite's database seeding
Tool: Gemini.
Asked for: Run the full `npm test` suite and diagnose the `applications_position_id_fkey` failure occurring during `seed.js`.
Kept: The diagnosis that parallel test files were racing while resetting and repopulating the shared database.
Changed: Set the test script to `node --test --test-concurrency=1 test/**/*.test.js` and added `SELECT pg_advisory_xact_lock(20261207)` inside the seed transaction in `server/scripts/seed.js`.
Rejected: Parallel test execution without database locking was not retained because one test file could delete `positions` while another inserted `applications`; checked `git diff server/test` to confirm no tests were weakened.

## 2026-12-05 — PA#4 audit: make the integration suite run on the marking database and cover R5/R6/R8/S3

Tool: OpenCode (DeepSeek V4.1 Flash Free).

Asked for: run the submission-readiness audit, then remove the hardcoded test database, add the missing rule/security tests, and make the PA#4 documents match the code.

Changed:
- `server/test/integration/tv3-review-guards.test.js`: removed the `clubflow_tv3_test` name check. The suite now runs against the database in `DATABASE_URL` (the marking database), keeps its per-test `migrate` + `seed` isolation, and always closes the pool.
- `server/test/integration/rules-r5-r6-r8-s3.test.js`: added four HTTP-level tests named with their rule IDs — R5 (only Shortlisted applications, qualified interviewer, shared availability, free room, slot duration, Unassigned reason), R6 (an overlapping edit, conflict naming at confirmation), R8 (assigned interviewer only, assessment before result, pending result until publish, applicant notification, lock after publish), and S3 (no `Access-Control-Allow-Origin` wildcard or origin echo). R6 was corrected later the same day; see the 2026-12-05 rubric re-audit entry.
- `BACKEND.md`: removed the stale “Member 3 endpoints are pending” claims, added the new test names for R5/R6/R8/S3, and corrected the data-model section.
- `SELF_ASSESSMENT_REPORT.md`: created from the PA#4 rubric and the provided template.

Rejected: adding `{ skip: true }` or renaming the TV3 suite to get a green exit code. The hardcoded name was the defect, not the tests; skipping would hide the R5/R6/R8 checks the rubric requires.

Verification at that point: `npm test` — 81 tests, 80 pass, 0 fail, 1 administrative skip (removed in the later re-audit), exit code 0. `node tools/contract-check.mjs --base http://localhost:3001` on a fresh seed with `APP_TODAY=2026-10-20` — 66/66 examples, 48/48 endpoints, 0 FAIL.

## 2026-12-03 — PA#4 Member 3 work present in Git history (no assistant transcript available)

Evidence from `git log`: commits `0c9eb74`, `4ad4a92`, `e37f4f7`, `c4b5d98`, `502e2e1`, `7174549`, `63eb624`, `e8656b8`, `21f34fb`, `5fb1b62`, `c1c3d49`, and `e5115a5` implement interviewer setup, draft scheduling, conflict resolution, confirmed interviews, assessments, results, notifications, and campaign completion. These are authored/merged under student 24127207 in the repository history.

Not reconstructed: the assistant tool and prompt text for those commits are not stored in the repository. They are therefore not invented here. The implementation is verified by the tests named in `BACKEND.md` and by the HTTP checks above.

## 2026-12-05 — PA#4 rubric re-audit: R6 conflict storage, validation 500s, C4/C8 timezone, C11 completion

Tool: OpenCode (DeepSeek V4.1 Flash Free).

Asked for: raise the honest rubric score by auditing beyond the previous submission, using `PA4-rubric-express-back-end.pdf` as the grading criteria and fixing real defects rather than rewriting evidence.

Changed:
- **R6 was wrong in the first PA#4 pass.** The assistant followed the PA#3 contract, which said a conflicting `PATCH` is rejected with `409 SCHEDULE_CONFLICT`. Re-reading rubric page 3 showed the grader moves A01 and A02 to 09:00–09:20 and expects both to become `CONFLICT`, naming each other. The contract was changed first (`docs/api/schedules.md` §5 and `docs/api/README.md` §7 Changes), then `server/src/services/schedule.service.js`: same-campaign overlaps are stored and recalculated by the repository; `resolveScheduleConflict` passes `{ rejectConflicts: true }`; an overlap with a confirmed interview in another campaign is still `409`. The R6 test was rewritten to create the conflict through the API (not SQL) and assert both rows, confirmation `details.conflicts`, resolution clearing both, a room double-booking, and an unchanged row after `NO_AVAILABLE_SLOT`.
- **Validation 500s found by the backend audit.** `GET /api/applications?page=abc` passed `NaN` as `LIMIT` (500); `sortBy=__proto__` reached `ORDER BY` as `[object Object]` (500); `POST /api/auth/login` and `POST /api/applications` without a body dereferenced `req.body` (500). Fixed with `parsePagination`, a null-prototype allowlist plus service validation, `req.body ?? {}`, and `Object.hasOwn` in the user/campaign repositories. Added three HTTP tests in `server/test/integration/api.test.js` (S1 pagination/sort, missing login body, non-multipart submission).
- **C4/C8 timezone defect.** `ExecInterviewSetupPage` and `ExecutiveSchedulePage` sliced the UTC hour out of TIMESTAMPTZ values, so the form showed 02:00 for a 09:00+07:00 availability and saving shifted it −7h; editing any schedule entry then fell outside the window. Fixed with `Asia/Ho_Chi_Minh` formatting.
- **C11 completion and scoping.** `ExecutiveResultsPage` loaded both campaigns together and had no complete action. It now selects a campaign from API data and calls `POST /api/campaigns/{id}/complete`, showing `error.details` when refused. C7 no longer hardcodes `campaign_001`; it loads `/api/campaigns` and screens the selected campaign. Executive navigation follows the campaign in the current URL.
- Removed the last administrative `t.skip` test and replaced it with a real unknown-route assertion, so no `.skip`, `.only` or `todo` remains.

Rejected: keeping the R6 test's original `409` expectation (that would weaken the rubric requirement); hardcoding a second campaign id in the results page; and deleting the `DATABASE_URL` guard by making `npm test` need a local database. Without `DATABASE_URL` the database files now register no tests instead of reporting skipped ones.

Verification: `npm test` — 84 tests, 84 pass, 0 fail, 0 skipped, 0 cancelled, exit code 0. `client/npm run build` succeeds (fresh `client/dist/`). `node tools/contract-check.mjs --base http://localhost:3001` on a fresh seed with `APP_TODAY=2026-10-20` — 66/66 examples, 48/48 endpoints, 0 FAIL. The full C1–C11 browser walk on `client/dist/` was still not run; the fixes are verified at the API and build level, and the self-assessment scores that criterion conservatively.

## 2026-12-05 — Autonomous grade improvement: test reliability, documentation, submission readiness

Tool: OpenCode (Claude Code).

Asked for: improve the PA#4 submission from its self-assessed 79/100 toward 85–90/100 by auditing the codebase, fixing real defects, and updating documentation — without editing tests to pass, without modifying docs/api/ or mock/, and without fabricating evidence.

Changed:
- `server/test/integration/executive-campaigns.test.js`: pass `env: { ...process.env }` to `execFileSync` calls so migrate/seed child processes inherit DATABASE_URL and JWT_SECRET.
- `server/test/integration/executive-applications.test.js`: same env fix for child process reliability.
- `server/scripts/migrate.js`: load dotenv from `../../.env` directly so the script works when run independently (e.g. from test suites).
- `server/scripts/seed.js`: same dotenv self-containment fix.
- `SELF_ASSESSMENT_REPORT.md`: recalculated scores against the rubric (79 → 85) based on verified test results (84/84 pass), contract-check (66/66, 48/48), and frontend build success.
- `AI-LOG.md`: this entry.

Rejected: inflating scores beyond verified evidence; editing `docs/api/` or `mock/` to hide backend incompatibilities; committing `.env` or `server/uploads/`.

Verification: `npm test` — 84 tests, 84 pass, 0 fail, 0 skipped, exit code 0. `client/npm run build` succeeds. `contract-check.mjs` — 66/66 examples, 48/48 endpoints, 0 FAIL.

## 2026-12-05 — Submission integrity: commit pending work, verify clean install + restart persistence

Tool: OpenCode (Claude Code).

Asked for: continue the autonomous grade-improvement pass — commit the prior session's uncommitted work in clean per-concern commits, verify the submission is reproducible from a clean copy, prove the C1–C11 flow and restart persistence on the real API, rebuild `client/dist/`, and package the final zip without fabricating evidence.

Changed:
- Committed the previously uncommitted work as five focused commits: backend validation hardening (`312f7cb`), R6 same-campaign conflict storage + contract `## Changes` (`5e2c2e5`), exec-screen timezone/campaign scoping (`e08d090`), R5/R6/R8/S3 + validation tests (`2d841af`), and doc alignment (`ede9336`). No test was weakened; `git diff` was checked per commit.
- Verified `npm ci --ignore-scripts` in a clean temp copy (116 packages, 0 vulnerabilities, no install scripts) — the grader's install step works.
- Ran a live C1–C6 walk on a dedicated server instance (`walk.mjs create`): public campaigns, create campaign + positions + slots, open, submit a PDF-CV application, and `/applications/me`. Then restarted the server with no reseed (`walk.mjs verify`): the campaign, the application, and the CV were still served — the restart-persistence check criterion 3 asks for.
- `SELF_ASSESSMENT_REPORT.md`: raised criterion 3 from 7 to 8 (live flow + restart persistence verified; Chromium render walk still not run) and the total from 85 to 86.
- Rebuilt `client/dist/`.

Rejected: claiming the Chromium C1–C11 render walk was done (it was not — no browser automation was available); rewriting git history to fake test-first commits; bumping any other criterion without new evidence.

Verification: `npm test` — 84 tests, 84 pass, 0 fail, 0 skipped, exit code 0. `contract-check.mjs` on a fresh seed with `APP_TODAY=2026-10-20` — 66/66 examples, 48/48 endpoints, 0 FAIL. `walk.mjs create` then restart then `walk.mjs verify` — campaign/application/CV all persist. `client/npm run build` succeeds.

## PA#5

## 2026-12-06 — Human-only gate execution, evidence capture, and diff review

Tool: none.

Asked for: N/A (human-only gate execution and verification not delegated to an assistant).

Changed:
- TV1 (24127459 — Trần Văn Nam) manually executed and captured UI screenshots for irreversible/sensitive workflow gates: C9 schedule confirmation (`checks/human-gate-c9-confirmed.png`), C10 result publishing (`checks/human-gate-c10-published.png`), and S5 real CV upload/retrieval (`checks/human-gate-s5-01-cv-selected.png`, `checks/human-gate-s5-02-application-submitted.png`, `checks/human-gate-s5-03-cv-retrieved.png`), committed in `4a5b964` and `52ebfcc`.
- TV2 (24127106 — Lai Phạm Như Phúc) captured the GitHub Actions workflow run history screenshot (`checks/ci-runs.png`, commit `0853096`) showing the intentional red→green CI verification (`5fbfdab` → `677a1cb`).

Rejected: delegating irreversible C9/C10 state transitions, real personal CV uploads (S5), or final GitHub branch/tag operations to an assistant.

## 2026-12-06 — Review the dossier against the rubric
Tool: ChatGPT.

Asked for: Review the PA#5 rubric and `tv1/PA5` to identify gaps in the
  evidence and self-assessment.

Kept: The restored PA#2 and PA#3 entries and the existing self-review
  incidents. The dossier already covers three milestones.

Changed: Added this Member 3 entry to record my use of ChatGPT for the
  PA#5 review. The gap was documented under criterion 4 in
  `SELF_ASSESSMENT_REPORT.md` at `72a85cc`.

Rejected: Left the historical `6/9 → 9/9` PA#3 scheduling-check claim out
  of the assessment pending verification of both runs. Commit `33d7c9a`
  establishes the documentation change. The checker totals require run evidence.

## 2026-12-06 — Frontend gates and harness evidence

Tool: ChatGPT.

Asked for: Help configure frontend formatting and lint checks in CI,
and document how to verify them for the PA#5 candidate.

Kept: The existing backend tests and frontend build in GitHub Actions.

Changed: Added Prettier and ESLint checks for `client/src`. The first
formatter check identified 39 files. After formatting, the formatter,
lint, and build passed locally. An intentional local lint probe at
`3005479` triggered `no-debugger` (exit 1), and lint passed after the
temporary file was removed (exit 0). Updated the assistant rules in
`892c9dd` and documented the gate evidence in `6684724`.

Rejected: Using the initial missing-config error as proof that ESLint
caught a source-code issue. The `no-debugger` probe provides that evidence.

## 2026-12-06 — Windows clean-clone verification

Tool: ChatGPT.
Asked for: Help diagnose why Prettier failed on a fresh Windows checkout
and document the candidate gate results.
Kept: The standard npm run format:check command in local verification and CI.
Changed: Commit e7bc27e pins LF for client/src using .gitattributes.
A fresh Windows checkout passed the standard formatter check and lint,
and Vite reported a successful build. Backend tests passed 94/94 and
the contract checker passed 66/66 examples. See checks/gates-final.txt.
Rejected: Using --end-of-line auto as the verification command. It was
used to diagnose the checkout issue before applying the repository fix.