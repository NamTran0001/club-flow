# BACKEND.md — ClubFlow PA#4 (Express backend)

## 1. Team

| Full name | Student ID | Role |
|---|---|---|
| Lai Phạm Như Phúc | 24127106 | Member 2 |
| Nguyễn Thục Nghi | 24127207 | Member 3 |
| Trần Văn Nam | 24127459 | Member 1 (this backend implementation) |

## 2. How to run it

Database: PostgreSQL 17, reached only through `DATABASE_URL`. No cloud database, no database file in the repository.

In `server/`:
```
npm ci --ignore-scripts
cp .env.example .env      # then set DATABASE_URL and a long random JWT_SECRET
npm run seed              # runs migrations and loads deterministic demo data
npm start                 # starts the Express server on PORT (default 3001)
npm test                  # runs the test suite (offline; requires DATABASE_URL)
```

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (required) |
| `JWT_SECRET` | JWT signing secret (required). The server refuses to start without it — no insecure fallback. |
| `JWT_EXPIRES_IN` | Access token lifetime, max 24 hours (default `1h`) |
| `PORT` | HTTP port the server listens on (default `3001`) |
| `UPLOAD_DIR` | Folder where uploaded CVs are stored, outside `server/src/` and never served publicly (default `../uploads`) |
| `APP_TODAY` | Optional "today" date (`YYYY-MM-DD`) for campaign open/closed comparisons; defaults to the current date |
| `CORS_ORIGIN` | Optional CORS allowlist. No CORS is added by default (the Vite proxy means the frontend needs none). |

## 3. Demo accounts

Created by `npm run seed`. Passwords are stored hashed with bcryptjs.

| Name in examples | Role | E-mail | Password |
|---|---|---|---|
| `exec` | Executive | `exec@clubflow.test` | `exec-demo` |
| `studentA` | Applicant | `studenta@clubflow.test` | `studenta-demo` |
| `studentB` | Applicant | `studentb@clubflow.test` | `studentb-demo` |
| `studentC` | Applicant | `studentc@clubflow.test` | `studentc-demo` |
| `studentD` | Applicant | `studentd@clubflow.test` | `studentd-demo` |
| `studentE` | Applicant | `studente@clubflow.test` | `studente-demo` |
| `studentF` | Applicant | `studentf@clubflow.test` | `studentf-demo` |
| `studentG` | Applicant | `studentg@clubflow.test` | `studentg-demo` |
| `int-content` | Interviewer | `int-content@clubflow.test` | `int-content-demo` |
| `int-comms` | Interviewer | `int-comms@clubflow.test` | `int-comms-demo` |
| `int-tech` | Interviewer | `int-tech@clubflow.test` | `int-tech-demo` |

No person is both an applicant and an interviewer.

## 4. Data model

Tables owned by Member 1 (this implementation):

| Table | Main fields | Links |
|---|---|---|
| `users` | `id`, `email`, `password_hash`, `full_name`, `role` (APPLICANT/EXECUTIVE/INTERVIEWER), `student_id`, `is_active`, `created_at`, `updated_at` | — |
| `campaigns` | `id`, `name`, `club_name`, `description`, `instructions`, `status` (DRAFT/OPEN/CLOSED/CONFIRMED/COMPLETED), `application_start_date`, `application_end_date`, `interview_date` | — |
| `positions` | `id`, `campaign_id`, `name`, `department`, `quota`, `description`, `requirements` | `campaign_id → campaigns.id` |
| `slots` | `id`, `campaign_id`, `start_time`, `end_time` | `campaign_id → campaigns.id` |
| `applications` | `id`, `campaign_id`, `position_id`, `applicant_id`, `student_id`, `full_name`, `email`, `phone`, `cv_file_name`, `cv_size_bytes`, `cv_storage_name`, `motivation_statement`, `availability_slot_ids` (JSONB), `status` (PENDING/SHORTLISTED/REJECTED), `submitted_at`, `internal_notes`, `reviewed_at` | `campaign_id → campaigns.id`, `position_id → positions.id`, `applicant_id → users.id` |

`applications` has a unique index on `(campaign_id, position_id, applicant_id)` enforcing rule R3 (one application per applicant per position).

Tables to be added by Members 2 and 3 (schedule, interviewers, rooms, assessments, results, notifications): not part of this implementation.

All timestamps are `TIMESTAMPTZ` in UTC. Schema is in version-controlled SQL migrations under `server/migrations/`.

## 5. Rules and checks

| Rule | Where enforced (file) | Test that proves it | Example request |
|---|---|---|---|
| R1 — Campaign publishes only when complete | `server/src/services/campaign.service.js` (Member 2: C3) | Member 2 | `POST /api/campaigns/{id}/open` |
| R2 — Application validated before stored | `server/src/services/application.service.js` | `test/integration/api.test.js` — "submits … successfully", "rejects … non-PDF", "rejects … oversized", "rejects … invalid slot" | `POST /api/applications` (multipart) |
| R3 — One application per position | `server/src/services/application.service.js` + unique DB index | `test/integration/api.test.js` — "rejects a duplicate application with 409" | `POST /api/applications` (studentA → campaign_001/position_001) |
| R4 — A decision changes one application | `server/src/repositories/application.repository.js` (Member 2/3: C7) | Member 2/3 | `PATCH /api/applications/{id}/screening` |
| R5 — Draft schedule follows the brief | Member 2 (C8/C9) | Member 2 | schedule endpoints |
| R6 — Every edit is re-checked | Member 2 (C8/C9) | Member 2 | schedule entry endpoints |
| R7 — Confirmation has conditions | Member 2 (C9) | Member 2 | `POST /api/campaigns/{id}/confirm` |
| R8 — Assessments and results | Member 2/3 (C10/C11) | Member 2/3 | assessment/result endpoints |
| S1 — No string-built queries | Parameterized SQL in `server/src/repositories/*.js`; sort/filter fields allowlisted | `test/unit/*.test.js` + integration | `?sortBy=submittedAt`; sign-in fields |
| S2 — No secret in code | `server/src/server.js` (fails without `JWT_SECRET`), `server/.env.example` | `test/unit/jwt.test.js` — "getJwtSecret throws when JWT_SECRET is missing" | start server without `JWT_SECRET` |
| S3 — No open CORS | No CORS middleware added; Vite proxy used | `test/unit/*.test.js` (no `Access-Control-Allow-Origin: *`) | `Origin: http://attacker.example` |
| S4 — Ownership checks | `server/src/services/application.service.js` (`getApplicationDetail`) | `test/integration/api.test.js` — "forbids another applicant", "studentB cannot read A01 CV", "CV download without a token returns 401" | `GET /api/applications/application_001` as studentB |
| S5 — Upload limits | `server/src/middleware/upload.middleware.js`, `server/src/services/application.service.js` | `test/integration/api.test.js` — "rejects … oversized CV", "rejects a non-PDF CV", "stores a real PDF named ../../index.js" | 5 MB+1 byte PDF; HTML as `cv.pdf`; `../../index.js` PDF |

## 6. Uploads

- Accepted: PDF only, validated by magic bytes (`%PDF-`), never by filename or declared MIME type.
- Maximum size: 5 MB (`multer` `LIMIT_FILE_SIZE` → `413 CV_TOO_LARGE`; anything larger is refused and not stored).
- Location: folder named by `UPLOAD_DIR` (default `../uploads`), outside `server/src/`, never served as a public static directory.
- Storage name: server-made-up (`<24 hex chars>.pdf`); the original filename is never used in a path (no path traversal; `../../index.js` is stored under a safe name).
- Access: `GET /api/applications/{applicationId}/cv` enforces the same ownership rules as the application (applicant own / executive / interviewer assigned), returns `Content-Type: application/pdf`, never HTML.

## 7. Sign-in

- The frontend (`client/`) keeps the bearer token in `localStorage` under `clubflow.auth.token` and sends `Authorization: Bearer <token>` on every protected request via `apiRequest` in `client/src/api/client.js`.
- Reason: keeps the session across page reloads while remaining accessible only to the same-origin page; a 401 clears the stored token and sends the user to sign-in.
- `POST /api/auth/login` returns `{ accessToken, user }`; `POST /api/auth/logout` clears the client session (stateless JWT, no server-side revocation).

## 8. Frontend integration

The React client (`client/`) already talks to the backend through relative `/api` paths only, using the single API client in `client/src/api/client.js` (`apiRequest` / `apiBlobRequest`). It never calls raw `fetch` and never hardcodes `http://localhost:3001`.

- `client/vite.config.js` proxies `/api` to `http://localhost:3001` in both `server.proxy` and `preview.proxy` (AGENTS.md §1). So in development/preview, `/api/...` is forwarded to whatever server runs on port 3001 — the real Express backend when it is running, or the mock API when that is running instead.
- Authentication: `AuthProvider` (`client/src/auth/AuthContext.jsx`) stores the bearer token in `localStorage` under `clubflow.auth.token`, restores the session with `GET /api/auth/me` on load, and sends `Authorization: Bearer <token>` on every protected request. A 401 clears the stored token and routes the user to sign-in.
- Protected routes use `ProtectedRoute` (`client/src/auth/ProtectedRoute.jsx`) with role checks (`client/src/auth/roles.js`).
- Mock support is preserved: the mock server (`mock/server.mjs`) still exists and can be used by running it on port 3001 instead of the Express backend; no frontend code needs to change because all calls go through the `/api` proxy.

No frontend code change was required to integrate with the real backend; the existing UI and business logic are preserved.

## 9. Product owner decisions

No product-owner post is relied on yet for Member 1's scope. The team follows the brief: rules R1–R8 and flaws S1–S5 are enforced on the server. Add a link to each post here before relying on a decision the brief leaves open.

## 9. Not done (Member 1 scope)

- Endpoints owned by Members 2 and 3 are not implemented here: campaign create/update/publish/close/confirm/complete (C3), positions/slots CRUD, interviewers, rooms, schedule (C4/C8/C9), application list/statistics/export/screening (C7), results (C11), notifications.
- The `interview` field in application responses is `null` until the schedule member implements confirmed appointments.
- Interviewer-assigned access to `GET /api/applications/{id}` and `GET /api/applications/{id}/cv` cannot be verified until the schedule/assignment table exists; interviewer access is denied by default (secure default, S4).
- Integration tests in `server/test/integration/api.test.js` require a running PostgreSQL in `DATABASE_URL` and were not executed locally (no PostgreSQL available in this environment); they are executed in the marking container.
