# brief.md — ClubFlow PA#4 (Backend Member 1)

PA#4 builds the Express server behind ClubFlow, implementing the PA#3 API contract
(`docs/api/`) with a PostgreSQL database, JWT sign-in, CV uploads, and server-side
enforcement of the brief's rules R1–R8 and the five security flaws S1–S5.

This file is the brief given to the assistant for Member 1's backend
responsibilities. The PA#3 content of this file remains in the git history.

## Member 1 responsibilities

### A. Shared backend foundation (all three members)
- Express application under `server/`, listening on `PORT`, serving the API under `/api`.
- PostgreSQL connection through `DATABASE_URL` only (`pg` pool).
- Version-controlled SQL migrations under `server/migrations/` plus `npm run seed` (idempotent: migrations then deterministic demo data).
- Shared user repository (`server/src/repositories/user.repository.js`); no module reimplements user SQL.
- Centralized error-handling middleware (`server/src/middleware/error.middleware.js`); no stack traces or internals in responses.
- Shared response shape per `docs/api/README.md` (§3–§4): `{success, message?, data, pagination?}` / `{success, false, message, error: {code, details?}}`.
- Authentication and authorization middleware: `authenticateToken`, `authorizeRoles(...)`.
- Architecture: Routes → Middleware → Controllers → Services → Repositories → Database. Parameterized SQL only. Business logic in services.

### B. Authentication and authorization (C2 — docs/api/auth.md)
- `POST /api/auth/login` (public): validate email/password, bcryptjs hash compare, sign JWT (`sub`=user id, `role`, `exp` from `JWT_EXPIRES_IN`, max 24h, signed with `JWT_SECRET`). Return `{accessToken, user}`. Unknown email and wrong password give the SAME `401 INVALID_CREDENTIALS`.
- `GET /api/auth/me` (authenticated): return the sanitized current user (never `password_hash`).
- `POST /api/auth/logout` (authenticated): stateless, return success.
- Roles: `APPLICANT`, `EXECUTIVE`, `INTERVIEWER`. Role read from the token, never from the request body.
- `authenticateToken`: Bearer scheme required, verify signature+expiration, load user from DB, reject missing/deleted/disabled accounts, attach sanitized `req.user`.
- `authorizeRoles(...)`: `403` for insufficient role.
- Never trust a user ID/email/role from the request body to identify the caller.
- No registration (accounts are pre-created, per the contract).

### C. Public campaigns (C1 — docs/api/campaigns.md)
- `GET /api/campaigns`: visitors see only `OPEN`/`CONFIRMED` campaigns (status filter applied within that rule); executives see all. Pagination (`page`, `limit`).
- `GET /api/campaigns/{campaignId}`: public for `OPEN`/`CONFIRMED`; executives may read any status; others `403`; unknown `404 CAMPAIGN_NOT_FOUND`.
- Return the exact response structure in the contract (field names, `positions` array, `pagination`).

### D. Application submission (C5 — docs/api/applications.md)
- `POST /api/applications` (applicant only, `multipart/form-data`): validate all required fields; campaign and position must exist and position must belong to campaign; `availabilitySlotIds` must be a non-empty JSON array of existing slots belonging to the campaign (no duplicates); campaign must be `OPEN`; CV must be a PDF ≤ 5 MB validated by magic bytes (`%PDF-`); motivation ≤ 300 words.
- Prevent duplicates: one application per applicant per position → `409 APPLICATION_ALREADY_EXISTS` with `existingApplicationId` and `existingApplicationCode`.
- Validation order: fields → campaign → position → slots → OPEN → CV → motivation → duplicate. Nothing stored on failure.
- CV upload (`UPLOAD_DIR`, outside `server/src/`, not public): memory storage, safe server-made-up filename (`<hex>.pdf`), no path traversal, magic-byte content validation, size limit, cleanup of the uploaded file if the DB transaction fails, ownership enforced on file access.

### E. My applications (C6 — docs/api/applications.md)
- `GET /api/applications/me` (applicant only): the caller's applications, identified from the token (never a client-supplied `applicantId`), with `campaignName`, `positionName`, `submittedAt`, `status`, `interview` (`null` until schedule confirmed), paginated.
- `GET /api/applications/{applicationId}`: applicant own / executive / interviewer assigned. Applicant and interviewer responses omit `internalNotes`; executive includes it. Ownership enforced on every request; `403` for another applicant's records; `404` when unknown.

## Security requirements (S1–S5, enforced by the server, proved by tests)

- S1 — No string-built queries: every query uses parameterized placeholders; sort/filter field names checked against an allowlist.
- S2 — No secret in code: no committed `.env`, no connection strings or JWT keys in source; no `JWT_SECRET` fallback; server stops without `JWT_SECRET`; `.env.example` lists every variable with a placeholder.
- S3 — No open CORS: no `Access-Control-Allow-Origin: *`, no origin echo; no CORS middleware added (Vite proxy).
- S4 — Ownership: applicants read only their own applications/CVs; interviewers read only assigned applications; executives read campaign-wide; `401` without a token; `403`/`404` otherwise; screening note never exposed to applicant/interviewer.
- S5 — Upload limits: 5 MB+1 byte refused (`413`/`400`); HTML named `cv.pdf` refused (magic bytes); `../../index.js` PDF stored under a safe name in `UPLOAD_DIR`; stored CVs served as `application/pdf`, never HTML.

## Constraints (never)
- Do not edit `docs/api/` or `mock/` unless the team agrees to a contract change.
- Do not add npm packages without asking the team (no install-script packages; `npm ci --ignore-scripts` must work).
- No hardcoded domain data in responses; every value comes from the API/database.
- No `!important`, no `<div>`/`<span>` interactive controls, no external CDNs.
