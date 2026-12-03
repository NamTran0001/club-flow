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
