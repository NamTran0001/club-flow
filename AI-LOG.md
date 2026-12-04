# AI-LOG.md — ClubFlow PA#4

## How to use it

- One entry per task where an assistant did part of the work.
- Three honest lines are enough. This is an account, not a transcript.
- Write it as you go. Reconstructing it the night before never reads true.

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
