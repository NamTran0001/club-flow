# BACKEND.md — ClubFlow PA#4 (Express backend)

## 1. Team

| Full name | Student ID | Role |
|---|---|---|
| Lai Phạm Như Phúc | 24127106 | Member 2 (Executive flow: campaigns, positions, slots, application review & screening) |
| Nguyễn Thục Nghi | 24127207 | Member 3 (Interviewer, scheduling, assessments, results & notifications) |
| Trần Văn Nam | 24127459 | Member 1 (Foundation, auth/JWT, public campaigns, applicant submission & CV upload) |

## 2. How to run it

Database: PostgreSQL 17, reached only through `DATABASE_URL`. No cloud database, no database file in the repository.

In `server/`:
```sh
npm ci --ignore-scripts
cp .env.example .env      # then set DATABASE_URL and a long random JWT_SECRET
npm run seed              # runs migrations and loads deterministic demo data
npm start                 # starts the Express server on PORT (default 3001)
npm test                  # runs the test suite (offline; requires DATABASE_URL)

```

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (required) |
| `JWT_SECRET` | JWT signing secret (required). The server refuses to start without it — no insecure fallback. |
| `JWT_EXPIRES_IN` | Access token lifetime, max 24 hours (default `1h`) |
| `PORT` | HTTP port the server listens on (default `3001`) |
| `UPLOAD_DIR` | Folder where uploaded CVs are stored, outside `server/src/` and never served publicly (default `uploads`, resolved relative to `server/`) |
| `APP_TODAY` | Optional "today" date (`YYYY-MM-DD`) for campaign open/closed comparisons (default `2026-10-20` in `.env.example`) |
| `CORS_ORIGIN` | Optional CORS allowlist. No CORS is added by default (the Vite proxy means the frontend needs none). |

## 3. Demo accounts

Created by `npm run seed`. Passwords are stored hashed with `bcryptjs`.

| Name in examples | Role | E-mail | Password |
| --- | --- | --- | --- |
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

* Seeded internal screening note on `A01` (`application_001`): `Portfolio tốt, phù hợp định hướng nội dung.`
* No person is both an applicant and an interviewer.

## 4. Data model

Tables implemented by Members 1 and 2 (`server/migrations/001_users.sql` – `005_applications.sql`):

| Table | Main fields | Links |
| --- | --- | --- |
| `users` | `id`, `email`, `password_hash`, `full_name`, `role` (`APPLICANT`/`EXECUTIVE`/`INTERVIEWER`), `student_id`, `is_active`, `created_at`, `updated_at` | — |
| `campaigns` | `id`, `name`, `club_name`, `description`, `instructions`, `status` (`DRAFT`/`OPEN`/`CLOSED`/`CONFIRMED`/`COMPLETED`), `application_start_date`, `application_end_date`, `interview_date` | — |
| `positions` | `id`, `campaign_id`, `name`, `department`, `quota`, `description`, `requirements` | `campaign_id → campaigns.id` |
| `slots` | `id`, `campaign_id`, `start_time`, `end_time` | `campaign_id → campaigns.id` |
| `applications` | `id`, `campaign_id`, `position_id`, `applicant_id`, `student_id`, `full_name`, `email`, `phone`, `cv_file_name`, `cv_size_bytes`, `cv_storage_name`, `motivation_statement`, `availability_slot_ids` (`JSONB`), `status` (`PENDING`/`SHORTLISTED`/`REJECTED`), `submitted_at`, `internal_notes`, `reviewed_at` | `campaign_id → campaigns.id`, `position_id → positions.id`, `applicant_id → users.id` |

`applications` has a unique index `uq_applications_campaign_position_applicant` on `(campaign_id, position_id, applicant_id)` enforcing rule R3 (one application per applicant per position).

Member 3 tables (`server/migrations/006_interviewer_setup.sql` – `010_position_assignment_cascade.sql`):

| Table | Main fields | Links |
| --- | --- | --- |
| `interviewer_positions` | `interviewer_id`, `campaign_id`, `position_id` | → `users.id`, `campaigns.id`, `positions.id` |
| `interviewer_availability` | `id`, `interviewer_id`, `campaign_id`, `start_time`, `end_time`, `is_available` | → `users.id`, `campaigns.id` |
| `rooms` | `id`, `name`, `location` | — |
| `schedules` | `campaign_id`, `interview_date`, `start_time`, `end_time`, `slot_duration`, `status` (`DRAFT`/`CONFIRMED`) | → `campaigns.id` |
| `interviews` | `id`, `campaign_id`, `application_id`, `interviewer_id`, `room_id`, `start_time`, `end_time`, `status` (`PROPOSED`/`CONFLICT`/`UNASSIGNED`/`CONFIRMED`/`COMPLETED`), `reason` | → `campaigns.id`, `applications.id`, `users.id`, `rooms.id` |
| `assessments` | `id`, `interview_id`, `score` (1–5), `recommendation` (`PASS`/`FAIL`), `comments`, `submitted_at` | → `interviews.id` |
| `results` | `application_id`, `status` (`PASS`/`FAIL`), `published`, `decided_at`, `published_at` | → `applications.id` |
| `notifications` | `id`, `application_id`, `applicant_id`, `type`, `title`, `message`, `is_read`, `created_at` | → `applications.id`, `users.id` |

All timestamps are `TIMESTAMPTZ` in UTC. Schema is in version-controlled SQL migrations under `server/migrations/`.

## 5. Rules and checks

| Rule | Where enforced (file) | Test that proves it | Example request |
| --- | --- | --- | --- |
| R1 — Campaign publishes only when complete | `server/src/services/campaign.service.js` (`createCampaign`, `openCampaign`) | `test/integration/executive-campaigns.test.js` — `"R1 creating a campaign with invalid dates or missing name returns 400 with field details"`, `"R1 publishing an incomplete draft campaign (zero positions) returns 400 and stays DRAFT"`, `"R1 adding a position and publishing a complete draft succeeds (200 OPEN)"` | `POST /api/campaigns/campaign_slots/open` with `Authorization: Bearer {{token:exec}}` → `400 VALIDATION_ERROR` (`details.positions`) |
| R2 — Application validated before stored | `server/src/services/application.service.js` (`submitApplication`) | `test/integration/api.test.js` — `"submits an application successfully with a PDF CV"`, `"S5 non-PDF CV is refused by magic bytes"`, `"S5 oversized CV (5 MB + 1 byte) is refused"`, `"rejects invalid interview slot ids"` | `POST /api/applications` (`multipart/form-data`) |
| R3 — One application per position | `server/src/services/application.service.js` + unique DB index | `test/integration/api.test.js` — `"R3 second application for the same position returns 409"` | `POST /api/applications` (`studentA` → `campaign_001` / `position_001`) → `409 APPLICATION_ALREADY_EXISTS` |
| R4 — A decision changes one application | `server/src/services/application.service.js` (`screenApplication`), `server/src/repositories/application.repository.js` (`updateScreening`) | `test/integration/executive-applications.test.js` — `"R4 screening A01 leaves A02 unchanged and keeps the internal note on A01 only"` | `PATCH /api/applications/application_001/screening` with `Authorization: Bearer {{token:exec}}` and `{"status":"REJECTED","internalNotes":"Updated note"}` |
| R5 — Draft schedule follows the brief | `server/src/services/schedule.service.js` (`generateSchedule`) | `test/integration/rules-r5-r6-r8-s3.test.js` — `"R5 schedules only Shortlisted applications with a qualified interviewer, shared availability, free room and the campaign slot duration"` | `POST /api/campaigns/campaign_001/close` then `POST /api/campaigns/campaign_001/schedule/generate` with `{"date":"2026-11-05","startTime":"09:00","endTime":"11:00","slotDuration":20}` → `200`; `GET /api/campaigns/campaign_001/schedule` shows only A01–A05, A05 `UNASSIGNED` with a reason |
| R6 — Every edit is re-checked | `server/src/services/schedule.service.js` (`editScheduleEntry`, `resolveScheduleConflict`, `confirmSchedule`), `server/src/repositories/schedule.repository.js` (conflict recalculation) | `test/integration/rules-r5-r6-r8-s3.test.js` — `"R6 marks both applications Conflict when A01 and A02 move to the same slot, and names both at confirmation"` | Generate a draft (`POST /api/campaigns/campaign_001/close`, then `POST .../schedule/generate`), move A01 into A02's slot with `PATCH .../schedule/entries/interview_001` → `200`; `GET .../schedule` shows A01 and A02 both `CONFLICT` with `conflictWith` naming each other; `POST /api/campaigns/campaign_001/confirm` → `409 CONFIRMATION_NOT_ALLOWED` with `details.conflicts` `["A01","A02"]`; `POST .../entries/interview_001/resolve` clears both; putting A03 in A04's room → both `CONFLICT`; an edit outside the applicant's slot → `409 NO_AVAILABLE_SLOT` and no stored change |
| R7 — Confirmation has conditions, and then nothing changes | `server/src/services/campaign.service.js` (`updateCampaign`, `addPosition`, `updatePosition`, `removePosition`, `createCampaignSlots`, `deleteCampaignSlot`), `server/src/services/application.service.js` (`screenApplication`) | `test/integration/executive-campaigns.test.js` — `"R7 editing a CONFIRMED campaign is refused with 409 CAMPAIGN_LOCKED"`; `test/integration/executive-applications.test.js` — `"R7 screening an application in a CONFIRMED campaign is refused with 409 APPLICATION_LOCKED"` | `PATCH /api/campaigns/campaign_002` with `Authorization: Bearer {{token:exec}}` → `409 CAMPAIGN_LOCKED`; `PATCH /api/applications/application_101/screening` → `409 APPLICATION_LOCKED` |
| R8 — Assessments and results | `server/src/services/assessment.service.js` (`saveAssessment`), `server/src/services/result.service.js` (`setFinalResult`, `publishFinalResult`) | `test/integration/rules-r5-r6-r8-s3.test.js` — `"R8 lets only the assigned interviewer assess a completed interview, then publishes the Executive result to the applicant"`; `test/integration/tv3-review-guards.test.js` — `"locks assessments after publishing or completing the campaign"` | `PUT /api/interviews/interview_101/assessment` as `int-content` → `403`; as `int-comms` → `200`; `PUT /api/applications/application_101/result` `{"status":"PASS"}` → `200`; `POST /api/applications/application_101/result/publish` → `200`; applicant `GET` sees `PASS` and a notification |
| S1 — No string-built queries | Parameterized SQL (`$1`, `$2`, …) in `server/src/repositories/*.js`; `sortBy` allowlisted against `['submittedAt', 'fullName', 'status']` | `test/integration/executive-applications.test.js` — `"S1 SQL injection payloads in search and sortBy do not return extra rows or 500"`; `test/integration/api.test.js` — `"S1 status filter built from strings never reaches SQL as code"` | `GET /api/applications?campaignId=campaign_001&search='%20OR%20'1'%3D'1` with `Authorization: Bearer {{token:exec}}` → `200` with `0` items |
| S2 — No secret in code | `server/src/utils/jwt.js` (throws when `JWT_SECRET` is missing), `server/.env.example` | `test/unit/jwt.test.js` — `"getJwtSecret throws when JWT_SECRET is missing"`; `test/integration/api.test.js` — `"S2 token signed with another secret is rejected"` | `git log -p -S "JWT_SECRET"` and starting `node src/server.js` without `JWT_SECRET` |
| S3 — No open CORS | No `cors()` middleware or wildcard in `server/src/app.js`; Vite proxy used | `test/integration/rules-r5-r6-r8-s3.test.js` — `"S3 sends no Access-Control-Allow-Origin for an attacker Origin"` | `GET /api/campaigns` and `OPTIONS /api/campaigns` with `Origin: http://attacker.example` → no `Access-Control-Allow-Origin` header at all (no wildcard, no echo) |
| S4 — Ownership and role checks | `server/src/middleware/role.middleware.js` (`authorizeRoles(ROLES.EXECUTIVE)`), `server/src/services/application.service.js` (`getApplicationDetail`, `exportApplicationsCsv`) | `test/integration/executive-campaigns.test.js` — `"S4 Applicant cannot create a campaign (403) while Executive can (201)"`; `test/integration/executive-applications.test.js` — `"S4 Applicant and Interviewer cannot list, screen, view statistics, or export applications (403)"`; `test/integration/api.test.js` — `"S4 another applicant cannot read application A01"`, `"S4 studentB cannot read A01 CV"` | `GET /api/applications?campaignId=campaign_001` as `studentA` or `int-content` → `403 FORBIDDEN`; `GET /api/applications/application_001` as `studentA` omits `internalNotes` |
| S5 — Upload limits | `server/src/middleware/upload.middleware.js`, `server/src/services/application.service.js` | `test/integration/api.test.js` — `"S5 non-PDF CV is refused by magic bytes"`, `"S5 oversized CV (5 MB + 1 byte) is refused"`, `"S5 real PDF named ../../index.js is stored under a safe name"` | `POST /api/applications` with 5 MB + 1 byte PDF → `413 CV_TOO_LARGE`; HTML renamed to `cv.pdf` → `400 INVALID_CV_FORMAT` |

## 6. Uploads

* Accepted: PDF only, validated by magic bytes (`%PDF-`), never by filename or declared MIME type.
* Maximum size: 5 MB (`multer` `LIMIT_FILE_SIZE` → `413 CV_TOO_LARGE`; anything larger is refused and not stored).
* Location: folder named by `UPLOAD_DIR` (default `uploads` inside `server/`), outside `server/src/`, never served as a public static directory.
* Storage name: server-made-up (`<24 hex chars>.pdf`); the original filename is never used in a path (no path traversal; `../../index.js` is stored under a safe name).
* Access: `GET /api/applications/{applicationId}/cv` enforces ownership rules (applicant own / executive / interviewer assigned), returns `Content-Type: application/pdf`, never HTML.

## 7. Sign-in and frontend integration

* The frontend (`client/`) keeps the bearer token in `localStorage` under `clubflow.auth.token` and sends `Authorization: Bearer <token>` on every protected request via `apiRequest` in `client/src/api/client.js`.
* Reason: keeps the session across page reloads while remaining accessible only to the same-origin page; a `401` clears the stored token and routes the user to sign-in.
* `POST /api/auth/login` returns `{ accessToken, user }`; `POST /api/auth/logout` clears the client session (stateless JWT, no server-side revocation).
* `client/vite.config.js` proxies `/api` to `http://localhost:3001` in both `server.proxy` and `preview.proxy`, so the built frontend (`client/dist/`) talks directly to the Express backend on relative `/api` paths.

## 8. Product owner decisions

No product-owner post outside the brief is relied on for Members 1 and 2 scope; rules R1–R8 and security constraints S1–S5 are enforced directly on the server.

## 9. Not done

* No contract endpoint is known to be missing. Interviewers, rooms, scheduling, assessments, results, and notifications are implemented in `server/src/` and covered by the tests named above and in the contract examples.
* Uploads are stored on local disk under `UPLOAD_DIR`; no object store/S3 bucket is configured, so no `marking.env` is needed.
* A same-campaign overlap sent through `PATCH /api/campaigns/{campaignId}/schedule/entries/{entryId}` is stored: both entries become `CONFLICT` and name each other, as the PA#4 rubric R6 requires. The schedule stays editable, `POST .../confirm` refuses while a conflict remains, and `POST .../resolve` recalculates both sides. An overlap with a confirmed interview in another campaign is still refused with `409 SCHEDULE_CONFLICT`. The contract change is recorded in `docs/api/README.md` §7 Changes.
