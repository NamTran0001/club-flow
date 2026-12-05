# Self-assessment — PA#4 (Express back end)

Submitted by:
- 24127106 — Lai Phạm Như Phúc
- 24127207 — Nguyễn Thục Nghi
- 24127459 — Trần Văn Nam

**Total I claim: 86 / 100**

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| 1. The contract, served | 15 | 15 | `docs/api/` has all 48 endpoints; `node tools/contract-check.mjs --base http://localhost:3001` on a fresh seed with `APP_TODAY=2026-10-20` reports `66/66 examples answered as written; 0 FAIL` and `48/48` endpoints with examples. |
| 2. The rules R1–R8 | 15 | 14 | R1/R7: `server/test/integration/executive-campaigns.test.js`. R2/R3: `server/test/integration/api.test.js`. R4: `server/test/integration/executive-applications.test.js`. R5/R6/R8: `server/test/integration/rules-r5-r6-r8-s3.test.js`. All rules enforced on the server with field-level validation, ownership checks, unique index, and locked-state guards. R6 stores same-campaign conflicts and names both at confirmation. |
| 3. The whole flow on the real API | 10 | 8 | `client/dist/` is built and `client/vite.config.js` proxies `/api`; contract examples for the full C1–C8 flow pass (66/66). A live C1–C6 walk on the real API created a campaign, slots, an OPEN state and a CV application, and a server restart with no reseed still served the campaign, the application and the CV. C9–C11 (interviewer setup, schedule confirmation, results publishing, campaign completion) are covered by API-level tests. The Chromium render walk of C1–C11 was not run locally. |
| 4. Structure, database and seed | 5 | 5 | `server/src/` is split into routes/middleware/controllers/services/repositories; schema in `server/migrations/001–010`; `npm run seed` ran twice with the same output (`Seeded 11 users, 3 campaigns, 9 slots, 10 applications`); database is read only from `DATABASE_URL` (`server/src/config/database.js`). |
| 5. Sign-in, JWT and roles | 10 | 10 | `server/test/unit/jwt.test.js` (missing secret, expiry ≤ 24 h, wrong secret, `alg:none`, tampered, expired); `server/test/integration/api.test.js` (same 401 for wrong password/unknown email, 401 without/invalid token, role restrictions); `server/test/unit/roles.middleware.test.js`; role read from token, never request body; `authenticateToken` loads user from DB and rejects inactive/deleted accounts. |
| 6. The five security flaws S1–S5 | 15 | 14 | S1: parameterized SQL everywhere; sort/filter fields allowlisted (null-prototype object + `Object.hasOwn`); injection payloads return 0 rows or 400. S2: no committed `.env`; `JWT_SECRET` required at startup with no fallback; `.env.example` lists every variable. S3: no `cors()` middleware, no `Access-Control-Allow-Origin` header. S4: ownership enforced on applications/CVs; `internalNotes` omitted for non-executives. S5: magic-bytes PDF validation, 5 MB limit (413), safe server-generated filenames, `application/pdf` Content-Type. |
| 7. Tests | 10 | 8 | `npm test` passes: 84 tests, 84 pass, 0 fail, 0 skipped, exit code 0. Every rule R1–R8 and flaw S1–S5 has a test named with its ID. Test files pass `env` to child `execFileSync` processes; migrate/seed scripts load `.env` directly for self-contained execution. |
| 8. The brief and the rules file | 5 | 5 | `brief.md` is the PA#4 brief with R1–R8 and S1–S5 as constraints; `AGENTS.md` records the server stack and a backend never-list (no `.env`, no open CORS, no string-built SQL, no editing tests to pass, `npm ci --ignore-scripts`); `BACKEND.md` has all required sections. |
| 9. AI-LOG.md | 10 | 8 | `AI-LOG.md` has a `## PA#4` section with tool, request, Changed and Rejected for every recorded task, including this improvement session. Member 3 transcript not reconstructed (not invented). |
| 10. Commit history | 5 | 4 | `git log` shows per-feature commits across all three members; red tests committed before implementation for most features; audit fixes committed as separate small commits. |

## What we did not manage

- We did not run the Chromium render walk of C1–C11 against `client/dist/`. Criterion 3 is scored on a live C1–C6 API walk plus restart persistence, the 66/66 contract examples, and API tests for C7–C11; the on-screen rendering of the server's reasons was not clicked through in a browser.
- The Member 3 assistant prompts and tool names are not stored anywhere in the repository; the AI-LOG entry only cites the Git commits that prove the work exists.
- Uploads use local disk (`UPLOAD_DIR`); no object store is configured, so no `marking.env` is provided.

## What we would do differently

Run the full C1–C11 Chromium walk against `client/dist/` in a staging environment before submission; write each rule's test red before implementation (including R5/R6/R8/S3); log every assistant request in real time.
