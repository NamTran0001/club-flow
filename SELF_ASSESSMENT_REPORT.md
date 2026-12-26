# Self-assessment — PA#5 (Harness and AI dossier)

Submitted by:
- 24127106 — Lai Phạm Như Phúc
- 24127207 — Nguyễn Thục Nghi
- 24127459 — Trần Văn Nam

**Total I claim: 90 / 100**

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| 1. The rules file and how it changed | 15 | 15 | `AGENTS.md` evolved across four milestones: `01c8fb0` created the PA#2 rules, `de3c058` adapted them to the PA#3 React frontend, `4b5241d` added the PA#4 server stack and never-rules, and `892c9dd` aligned the rules with the PA#5 Express/PostgreSQL build and documented the verification commands. `HARNESS.md` §3 and §4.1 trace the changes to Git history. Sections §4–5 connect the single `apiRequest` rule to the PA#3 raw-`fetch` incident and the sort/filter allowlist rule to the PA#4 validation incident. Section §4.4 identifies where the timing or motivation is inferred. |
| 2. Gates that run and can fail | 25 | 21 | `HARNESS.md` documents five gates: backend tests, frontend build, API contract check, frontend formatting, and frontend lint. GitHub Actions runs the backend tests, formatter, linter, and frontend build. On a fresh Windows clone at `e7bc27e`, Prettier and ESLint passed, Vite built successfully, backend tests passed 94/94 across 9 suites, and the contract checker passed 66/66 examples with 48/48 README endpoints covered, 0 FAIL, and exit code 0 (`checks/gates-final.txt`). Prettier flagged 39 files in the Windows checkout at `c6e89cc` before the LF fix in `e7bc27e`. An intentional local ESLint probe at `3005479` triggered `no-debugger` (exit 1), and lint passed after the probe was removed (exit 0). The post-fix frontend CI job is linked in `HARNESS.md`. The Actions screenshot covers PA#5 only, and the contract checker runs locally. |
| 3. Self-review: what the harness caught | 25 | 24 | `HARNESS.md` §5 documents 7 verified incidents across **three milestones**: PA#2 (`309937d` 1280px `.positions-grid` layout; `ea1d055` JS-disabled `<details open>` & heading hierarchy), PA#3 (`38c0dad` raw `fetch` → `apiRequest` & explicit `<label htmlFor>`), and PA#4 (`2294f83` S1 SQL injection + S4 `internalNotes`/`positionName` leak; `312f7cb` validation 500s; `5e2c2e5` R6 conflict model; `ddcbd0b` debug artifacts reverted). Includes automated test-gate catches (S1/S4/R6) and DevTools/compliance catches; every commit exists in Git history and matches `AI-LOG.md`. |
| 4. AI-LOG.md for the whole project | 20 | 18 | `AI-LOG.md` at repo root covers PA#2, PA#3, PA#4, and PA#5 in order with Tool / Request / Changed / Rejected naming concrete, commit-backed changes. The PA#2 (`309937d`) and PA#3 (`38c0dad`) entries were restored verbatim, with a recovery note explaining their deletion in `e723996`. The 2026-12-06 entry “PA#5 Member 3 (24127207): Review the dossier against the rubric” in `AI-LOG.md` records Member 3’s use of ChatGPT to review the PA#5 evidence and self-assessment. We claim 18/20 because the PA#2 and PA#3 entries were recovered from Git history and the details of Member 3's assistant use in PA#3 and PA#4 remain unverified. |
| 5. Human gates | 10 | 9 | `HARNESS.md` §6 lists irreversible/sensitive steps (DB reset/seed, branch push, C9 schedule confirm, C10 result publish, S5 real CV upload, Actions capture & diff review) with who ran each (`4a5b964`, `52ebfcc`, `0853096`) and where recorded (`checks/gates-final.txt`, `checks/human-gate-*.png`, `checks/ci-runs.png`). Matched to a `2026-12-06` `Tool: none` entry in `AI-LOG.md` for work not delegated to the assistant; `server/.env.example` lists variables without live secrets. Not 10: `.env.example` lives under `server/` rather than repo root. |
| 6. Commit history of the harness | 5 | 3 | Git history records the rules-file changes in `01c8fb0`, `de3c058`, `4b5241d`, and `892c9dd`, the original CI workflow in `8ed55df`, the frontend gate setup in `3005479`, the harness documentation update in `6684724`, and the Windows LF fix in `e7bc27e`. The project retains earlier evidence commits such as `db1653a` and `0853096`. Several PA#5 harness changes were concentrated on 2026-12-06, so we claim 3/5. |

## What we did not manage

- The API contract gate remains manual. It requires a fresh seed and `APP_TODAY=2026-10-20` because the examples change database state. The TV3 run is recorded in `checks/gates-final.txt` and passed 66/66 examples with 0 FAIL and exit code 0.
- `checks/ci-runs.png` covers one milestone, PA#5, including the intentional red run at `5fbfdab` and the green run at `677a1cb`.
- The formatter and linter cover `client/src`. Backend verification uses the test suite and API contract check.
- Member 3 (`24127207`) documented their use of ChatGPT for PA#5 in `AI-LOG.md`. Git commits record their earlier implementation work. The details of their assistant use in PA#3 and PA#4 remain unverified.

## Honesty note

This self-assessment claims 90/100 across the six PA#5 criteria. The TV3
candidate provides an updated rules file, frontend formatting and lint
gates, and fresh Windows checkout evidence at `e7bc27e`. The run recorded
94/94 backend tests and 66/66 contract examples passing. Criterion 2 is
scored at 21/25 because the Actions screenshot covers one milestone and
the contract checker runs locally. Criterion 6 remains at 3/5 because
several PA#5 harness changes were concentrated on 2026-12-06.
