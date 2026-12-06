# Self-assessment — PA#5 (Harness and AI dossier)

Submitted by:
- 24127106 — Lai Phạm Như Phúc
- 24127207 — Nguyễn Thục Nghi
- 24127459 — Trần Văn Nam

**Total I claim: 74 / 100**

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| 1. The rules file and how it changed | 15 | 14 | `AGENTS.md` (49 lines) changed in 3 commits across the semester: `01c8fb0` (PA#2 creation), `de3c058` (PA#3 React rewrite), `4b5241d` (PA#4 server line + 5 never-rules). `HARNESS.md` §3 timeline traces each rule line to an incident / `AI-LOG.md` entry. Stack, commands, and never-list are present and current. Not 15: mild staleness admitted (`HARNESS.md` §2.7 mock framing) and some incident→rule links are inferred rather than stated in commit messages (`HARNESS.md` §4.4). |
| 2. Gates that run and can fail | 25 | 17 | Three gates defined in `HARNESS.md` §The gates: backend tests (`cd server && npm test`), frontend build (`cd client && npm run build`), API contract check (`node tools/contract-check.mjs`). Backend tests 84/84 pass (`checks/gates-final.txt`, CI); client build passes (`checks/gates-final.txt`, exit 0); `contract-check.mjs` exits non-zero on FAIL (verified in source, line 588); CI ran tests+build on every push and went red→green (`5fbfdab` → `677a1cb`). Not higher: no linter/formatter gate (documented gap); `checks/ci-runs.png` shows PA#5 runs only (one milestone, not more than one); contract-check output not yet in `checks/gates-final.txt` (requires PostgreSQL access not available in this environment). |
| 3. Self-review: what the harness caught | 25 | 19 | `HARNESS.md` §5 documents 4 incidents, each with what the assistant produced, which check caught it, the fix commit, and the rule added: S1 SQL injection (`2294f83`, `312f7cb`), S4 `internalNotes`/`positionName` leak (`2294f83`), R6 wrong conflict model (`5e2c2e5`), debug artifacts committed then reverted (`ddcbd0b`). At least one caught by the automated test gate (S1/S4/R6 via test gate); all fix commits exist in history. Not higher: all 4 incidents are from PA#4 only — the rubric's top band requires incidents from at least two milestones; no PA#2/PA#3 caught-incident is documented (`HARNESS.md` §5 milestone coverage check). |
| 4. AI-LOG.md for the whole project | 20 | 14 | `AI-LOG.md` at repo root, entries dated in order (2026-12-01 → 2026-12-05), each with Tool / Asked for / Kept / Changed / Rejected naming concrete, checkable things (e.g. magic-bytes CV switch, `req.body ?? {}`, R6 contract change first). File history shows growth across commits (`38c0dad`, `4615ed1`, `4b5241d`, `ede9336`, `7b54db8`, `4a5b964`). Not higher: no PA#2/PA#3 content entries (every entry is PA#4/PA#5); Member 3 (24127207) has no entries — their work is cited via Git commits only ("not invented"). |
| 5. Human gates | 10 | 7 | `HARNESS.md` §6 lists human-gated steps (DB reset/migrate/seed, C9 schedule confirm, C10 result publish, S5 real CV upload) with who ran each (TV1 – Trần Văn Nam) and where recorded (`checks/gates-final.txt`, `checks/human-gate-*.png`). `server/.env.example` lists every variable with placeholders, no values; no secret committed anywhere in history. Not higher: DB reset date "not recorded in the repository"; no clear "work the team chose not to delegate and why" matched to a `Tool: none` / `Rejected` `AI-LOG.md` entry; no root-level `.env.example` (only `server/.env.example`). |
| 6. Commit history of the harness | 5 | 3 | Harness changes are separate commits with descriptive messages: `AGENTS.md` ×3 (`01c8fb0`, `de3c058`, `4b5241d`), CI `8ed55df`, gates-final `db1653a`, ci-runs `0853096`, `HARNESS.md` ×4, `AI-LOG.md` ×5. Not higher: all PA#5 harness work (14 commits) was done on 2026-12-06 — "a milestone's harness changes bunched into its last evening," which the rubric caps at this band. Commit dates and `AI-LOG.md` dates are consistent. |

## What we did not manage

- Could not run the API contract gate (`tools/contract-check.mjs`) against a live seeded server in this audit environment: PostgreSQL superuser access was unavailable (`psql -U postgres -w` fails — password authentication required, no superuser password known), so the `clubflow` user/database could not be created and the server could not be seeded. A teammate with database access must run `node tools/contract-check.mjs --base http://localhost:3001` at the `final` commit and paste the genuine output + exit code into `checks/gates-final.txt` before submission.
- `checks/ci-runs.png` shows PA#5 CI runs only (one milestone, including the intentional red run `5fbfdab` → green `677a1cb`); it does not show runs from more than one milestone.
- No project-level linter/formatter gate exists (documented as a known gap in `HARNESS.md` §1 and §7).
- The Member 3 assistant prompts/tool names are not stored in the repository (their work is proven by Git commits, not reconstructed).

## Honesty note

This self-assessment claims 74 / 100 against PA#5's six criteria. It deliberately does not reuse PA#4's ten-criterion assessment (which claimed 86 / 100). The gap between a self-claimed 86 and this defensible 74 would exceed the ±10 tolerance and trigger the rubric's honesty adjustment (−3); this report stays within tolerance and names the criteria responsible for lost points (criteria 2, 3, 4, 6).
