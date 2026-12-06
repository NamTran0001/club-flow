# Self-assessment — PA#5 (Harness and AI dossier)

Submitted by:
- 24127106 — Lai Phạm Như Phúc
- 24127207 — Nguyễn Thục Nghi
- 24127459 — Trần Văn Nam

**Total I claim: 86 / 100**

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| 1. The rules file and how it changed | 15 | 14 | `AGENTS.md` (49 lines) changed in 3 commits across the semester: `01c8fb0` (PA#2 creation), `de3c058` (PA#3 React rewrite), `4b5241d` (PA#4 server line + 5 never-rules). `HARNESS.md` §3 timeline traces each rule line to an incident / `AI-LOG.md` entry. Stack, commands, and never-list are present and current. Not 15: mild staleness admitted (`HARNESS.md` §2.7 mock framing) and some incident→rule links are inferred rather than stated in commit messages (`HARNESS.md` §4.4). |
| 2. Gates that run and can fail | 25 | 18 | Three gates defined in `HARNESS.md` §The gates: backend tests (`cd server && npm test`), frontend build (`cd client && npm run build`), API contract check (`node tools/contract-check.mjs`). Backend tests 84/84 pass (`checks/gates-final.txt`, CI); client build passes (`checks/gates-final.txt`, exit 0); `contract-check.mjs` passed 66/66 (`0 FAIL`, 48/48 README endpoints, exit code 0) on a freshly seeded server with `APP_TODAY=2026-10-20` (`checks/gates-final.txt`); CI ran tests+build on every push and went red→green (`5fbfdab` → `677a1cb`). Conservative in 15–21 band: no linter/formatter gate (documented gap); `checks/ci-runs.png` shows PA#5 runs only (one milestone, not more than one); `contract-check.mjs` is manual-only (not run in GitHub Actions CI). |
| 3. Self-review: what the harness caught | 25 | 24 | `HARNESS.md` §5 documents 7 verified incidents across **three milestones**: PA#2 (`309937d` 1280px `.positions-grid` layout; `ea1d055` JS-disabled `<details open>` & heading hierarchy), PA#3 (`38c0dad` raw `fetch` → `apiRequest` & explicit `<label htmlFor>`), and PA#4 (`2294f83` S1 SQL injection + S4 `internalNotes`/`positionName` leak; `312f7cb` validation 500s; `5e2c2e5` R6 conflict model; `ddcbd0b` debug artifacts reverted). Includes automated test-gate catches (S1/S4/R6) and DevTools/compliance catches; every commit exists in Git history and matches `AI-LOG.md`. |
| 4. AI-LOG.md for the whole project | 20 | 18 | `AI-LOG.md` at repo root covers PA#2, PA#3, PA#4, and PA#5 in order with Tool / Request / Changed / Rejected naming concrete, commit-backed changes. The PA#2 (`309937d`) and PA#3 (`38c0dad`) entries were restored verbatim, with a recovery note explaining their deletion in `e723996`. The 2026-12-06 entry “PA#5 Member 3 (24127207): Review the dossier against the rubric” in `AI-LOG.md` records Member 3’s use of ChatGPT to review the PA#5 evidence and self-assessment. We claim 18/20 because the PA#2 and PA#3 entries were recovered from Git history and the details of Member 3's assistant use in PA#3 and PA#4 remain unverified. |
| 5. Human gates | 10 | 9 | `HARNESS.md` §6 lists irreversible/sensitive steps (DB reset/seed, branch push, C9 schedule confirm, C10 result publish, S5 real CV upload, Actions capture & diff review) with who ran each (`4a5b964`, `52ebfcc`, `0853096`) and where recorded (`checks/gates-final.txt`, `checks/human-gate-*.png`, `checks/ci-runs.png`). Matched to a `2026-12-06` `Tool: none` entry in `AI-LOG.md` for work not delegated to the assistant; `server/.env.example` lists variables without live secrets. Not 10: `.env.example` lives under `server/` rather than repo root. |
| 6. Commit history of the harness | 5 | 3 | Harness changes are separate commits with descriptive messages: `AGENTS.md` ×3 (`01c8fb0`, `de3c058`, `4b5241d`), CI `8ed55df`, gates-final `db1653a`, ci-runs `0853096`, `HARNESS.md`, `AI-LOG.md`. Not higher: PA#5 harness work was bunched on 2026-12-06 — "a milestone's harness changes bunched into its last evening," which the rubric caps at this band. |

## What we did not manage

- The API contract gate (`tools/contract-check.mjs`) is manual-only (not executed in GitHub Actions CI) and requires a freshly seeded database plus `APP_TODAY=2026-10-20` before each run due to sequential state mutations (verified and recorded in `checks/gates-final.txt`: 66/66 examples, 0 FAIL, exit code 0).
- `checks/ci-runs.png` shows PA#5 CI runs only (one milestone, including the intentional red run `5fbfdab` → green `677a1cb`); it does not show runs from more than one milestone.
- No project-level linter/formatter gate exists (documented as a known gap in `HARNESS.md` §1 and §7).
- Member 3 (`24127207`) documented the use of ChatGPT for the PA#5 dossier review in `AI-LOG.md`. Git commits record Member 3's earlier implementation work. The details of their assistant use in PA#3 and PA#4 remain unverified.

## Honesty note

This self-assessment claims 86 / 100 against PA#5's six criteria, grounded in the restored PA#2/PA#3 `AI-LOG.md` history (`309937d`, `38c0dad`), multi-milestone incident traceability in `HARNESS.md` §5, the `66/66` contract-check output in `checks/gates-final.txt`, and the `Tool: none` human-gate log. Criteria 2 (18/25) and 6 (3/5) remain conservatively scored for the missing linter/formatter, PA#5-only CI screenshot, and bunched PA#5 commits.
