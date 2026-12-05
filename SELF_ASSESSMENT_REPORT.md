# Self-assessment — PA#4 (Express back end)

Submitted by:
- 24127106 — Lai Phạm Như Phúc
- 24127207 — Nguyễn Thục Nghi
- 24127459 — Trần Văn Nam

**Total I claim: 79 / 100**

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| 1. The contract, served | 15 | 14 | `docs/api/` has all 48 endpoints; `node tools/contract-check.mjs --base http://localhost:3001` on a fresh seed with `APP_TODAY=2026-10-20` reports `66/66 examples answered as written; 0 FAIL` and `48/48` endpoints with examples. |
| 2. The rules R1–R8 | 15 | 12 | R1/R7: `server/test/integration/executive-campaigns.test.js` (`R1 creating a campaign with invalid dates…`, `R7 editing a CONFIRMED campaign…`). R2/R3: `server/test/integration/api.test.js` (`submits an application successfully with a PDF CV`, `R3 second application…`). R4: `server/test/integration/executive-applications.test.js` (`R4 screening A01 leaves A02 unchanged…`). R5/R6/R8: `server/test/integration/rules-r5-r6-r8-s3.test.js`. R6 is enforced by refusing the overlapping edit; a legacy `CONFLICT` row is still named at confirmation (see `BACKEND.md` §9). |
| 3. The whole flow on the real API | 10 | 6 | `client/dist/` is built (3 files, 305,379 bytes) and `client/vite.config.js` proxies `/api`; contract examples for the full flow pass. We did **not** run the C1–C11 browser walk, so this is deliberately below full marks. |
| 4. Structure, database and seed | 5 | 5 | `server/src/` is split into routes/middleware/controllers/services/repositories; schema in `server/migrations/001–010`; `npm run seed` ran twice with the same output (`Seeded 11 users, 3 campaigns, 9 slots, 10 applications`); database is read only from `DATABASE_URL` (`server/src/config/database.js`). |
| 5. Sign-in, JWT and roles | 10 | 9 | `server/test/unit/jwt.test.js` (missing secret, expiry ≤ 24 h, wrong secret, `alg:none`, tampered, expired); `server/test/integration/api.test.js` (same 401 for wrong password and unknown e-mail, 401 without/invalid token, role restrictions); `server/test/unit/roles.middleware.test.js`. |
| 6. The five security flaws S1–S5 | 15 | 13 | S1: `S1 SQL injection payloads in search and sortBy…` and `S1 status filter built from strings…`. S2: `getJwtSecret throws when JWT_SECRET is missing`, `S2 token signed with another secret is rejected`, `S2 alg:none…`, `S2 expired…`, `S2 tampered payload…`. S3: `S3 sends no Access-Control-Allow-Origin for an attacker Origin`. S4: `S4 another applicant cannot read application A01`, `S4 studentB cannot read A01 CV`, `S4 CV download without a token returns 401`, `S4 Applicant and Interviewer cannot list…`. S5: `S5 non-PDF CV…`, `S5 oversized CV…`, `S5 real PDF named ../../index.js…`. |
| 7. Tests | 10 | 6 | `npm test` passes: 81 tests, 80 pass, 0 fail, 1 intentional skip (no `DATABASE_URL`), exit code 0. Every rule R1–R8 and flaw S1–S5 now has a test named with its ID. Reduced because the new R5/R6/R8/S3 tests were added during this audit rather than committed red before the implementation, so the “written first” history is only partially evidenced. |
| 8. The brief and the rules file | 5 | 5 | `brief.md` is the PA#4 brief with R1–R8 and S1–S5 as constraints; `AGENTS.md` records the server stack and a backend never-list (no `.env`, no open CORS, no string-built SQL, no editing tests to pass, `npm ci --ignore-scripts`); `BACKEND.md` has all required sections. |
| 9. AI-LOG.md | 10 | 6 | `AI-LOG.md` has a `## PA#4` section with tool, request, Changed and Rejected for the recorded tasks, including the audit entry for this fix. Reduced because the Member 3 prompt/tool transcript is not in the repository; it is not reconstructed or invented. |
| 10. Commit history | 5 | 3 | `git log` shows many per-feature commits (e.g. `0c9eb74`–`e5115a5` for Member 3, `e196243`/`6978c3b` for R1/R4/R7/S1/S4 tests, `b61d81f` for the application window). Reduced because some commits mix several parts and the audit tests/docs were added after the implementation. |

## What we did not manage

- We did not run the C1–C11 browser walk against `client/dist/`; criterion 3 is scored on contract-level evidence only.
- The new R5/R6/R8/S3 tests were written during the final audit, not before their code, so the strict “test first, red, commit” history is not available for them.
- The Member 3 assistant prompts and tool names are not stored anywhere in the repository; the AI-LOG entry only cites the Git commits that prove the work exists.
- Uploads use local disk (`UPLOAD_DIR`); no object store is configured, so no `marking.env` is provided.

## What we would do differently

Write each rule's test, run it red, and commit it before asking for the implementation — including R5/R6/R8/S3 — and log every assistant request as it happens so the AI-LOG does not need reconstruction.
