# AI Assistant Prompts — PA#3 (`brief.md`)

Below are the prompts given to the AI assistant in chronological order for PA#3 (Executive Core: Shared Layout/States, C3 Campaign Management, C4 Interview Setup, and C7 Application Review).

---

## Prompt 1 — Shared Layout, Navigation & Data State Components

```text
Read AGENTS.md, FRONTEND.md, and docs/api/README.md before writing any code.

Build the shared application layout and reusable data-state UI components in `client/src/`:
1. Shared Layout (`AppLayout` with responsive Navbar/Sidebar):
   - Show navigation links strictly matching the signed-in user's role from `useAuth()` (`EXECUTIVE`, `APPLICANT`, `INTERVIEWER`, or Visitor) and the routes in `FRONTEND.md`.
   - Use `<header>`, `<nav>`, `<main>`, and `<footer>` landmarks, `<Link>` for navigation, and `<button>` for actions (no template footer text).
   - Ensure standalone links/buttons are >= 44px tall at 360px and there is zero horizontal scroll at 360px, 768px, and 1280px.
2. Reusable State Components:
   - `LoadingState`: accessible loading indicator (`role="status"`).
   - `ErrorState`: displays the error message and a working `Retry` button (`<button type="button">`).
   - `EmptyState`: displays a clear empty message so lists never render blank in `MOCK_MODE=empty`.

Constraints:
- Use only the existing stack in `client/package.json` (React, React Router, bundled Plain CSS). Do NOT add new dependencies.
- Do NOT edit `docs/api/` or `mock/`.
- Do NOT hardcode any domain data.

How done is checked:
- Verify the layout renders cleanly at 360px, 768px, and 1280px with zero horizontal scroll (`document.documentElement.scrollWidth > document.documentElement.clientWidth` is false) and tap targets >= 44px.
- Verify role-based navigation links match `FRONTEND.md` for `exec`, `studentA`, and `int-content`.
```

---

## Prompt 2 — Step C3: Executive Campaign Management (Create, Edit, Preview, Publish)

```text
Read AGENTS.md, FRONTEND.md, docs/api/README.md, and docs/api/campaigns.md.

Build the Executive Campaign Management screens for Step C3 and wire them into `client/src/App.jsx` under the `EXECUTIVE` `ProtectedRoute`:
- Routes: `/exec/campaigns/new` and `/exec/campaigns/:campaignId/edit` (plus a campaign list/switcher if needed to reach existing campaigns).
- Features:
  1. Load existing campaign details via `GET /api/campaigns/{campaignId}` when editing. Show `LoadingState`, `ErrorState` (with Retry), and `EmptyState`.
  2. Campaign form fields with visible `<label>`: `name`, `clubName`, `description`, `instructions`, `applicationStartDate`, `applicationEndDate`, `interviewDate`, and dynamic `positions` rows (`department`, `name`, `quota`, `description`, `requirements`) that can be added and removed via `POST/PATCH/DELETE /api/campaigns/{campaignId}/positions`.
  3. Actions:
     - `Save as Draft` (`POST /api/campaigns` or `PATCH /api/campaigns/{campaignId}`).
     - `Preview Campaign` (shows what students will see without leaving/losing unsaved form data).
     - `Publish Campaign` (`POST /api/campaigns/{campaignId}/open`).
  4. Validation & Read-only state:
     - Validate required fields and date order (`applicationEndDate > applicationStartDate`, `interviewDate > applicationEndDate`, `quota >= 1`) before sending; display one error message per field next to it (including inside position rows).
     - Map `400 VALIDATION_ERROR` `error.details` from the API onto matching fields, keep user-entered values on error, and disable submit while in flight.
     - When `status === "CONFIRMED"`, render the campaign as read-only and disable editing/publishing.

Constraints:
- Call ONLY endpoints in `docs/api/campaigns.md` via `apiRequest` (`client/src/api/client.js`, relative `/api` paths only). If an endpoint or field is missing, stop and tell me — do NOT edit `docs/api/` or `mock/`.
- No hardcoded campaign data, no new dependencies, no "verified" text, and follow all PA#2 semantic/responsive rules.

How done is checked:
- Test opening `/exec/campaigns/new` and `/exec/campaigns/campaign_001/edit` directly and after reload as `exec`.
- Test all four mock modes (`normal`, `slow`, `error` + Retry, `empty`).
- Test invalid dates / missing fields stay on screen with field-level errors; test adding/removing a position row and publishing.
- Check 360px, 768px, and 1280px viewports and run `git diff docs/api mock` to confirm no unintended changes.
```

---

## Prompt 3 — Step C4: Executive Interview Setup (Interviewers, Availability & Rooms)

```text
Read AGENTS.md, FRONTEND.md, docs/api/interviewers.md, and docs/api/schedules.md (for `/api/rooms`).

Build the Executive Interview Setup screen for Step C4 at `/exec/campaigns/:campaignId/interviewers` under the `EXECUTIVE` `ProtectedRoute`:
- Load interviewers (`GET /api/interviewers`), campaign details (`GET /api/campaigns/{campaignId}`), available rooms (`GET /api/rooms`), and each interviewer's availability (`GET /api/interviewers/{interviewerId}/availability?campaignId={campaignId}`).
- Allow the Executive to:
  1. Assign each interviewer to one or more positions in the campaign (`PUT /api/interviewers/{interviewerId}/positions`).
  2. Configure each interviewer's available time slots on the campaign's `interviewDate` (`PUT /api/interviewers/{interviewerId}/availability`).
  3. Select rooms from the existing room list and choose one campaign-wide slot duration (`15`, `20`, or `30` minutes).
- Show `LoadingState`, `ErrorState` (with Retry), and `EmptyState`.
- Validate inputs before sending, display API `400` / `409` errors clearly without losing form state, prevent double submits, and lock controls when the campaign is `CONFIRMED`.

Constraints:
- Call ONLY endpoints in `docs/api/` via `apiRequest` (relative `/api` paths only). Stop and report if anything is missing; do NOT edit `docs/api/` or `mock/`.
- No hardcoded interviewers/rooms, no new dependencies, and follow all responsive/semantic rules at 360px, 768px, and 1280px.

How done is checked:
- Open `/exec/campaigns/campaign_001/interviewers` directly as `exec` and verify reload works.
- Test `normal`, `slow`, `error` (Retry), and `empty` mock modes.
- Verify saving position assignments and availability updates the UI from the API response without page reload.
- Check 360px, 768px, and 1280px viewports and `git diff docs/api mock`.
```

---

## Prompt 4 — Step C7: Executive Application Review (List, Filters, Drawer, Screening & CSV Export)

```text
Read AGENTS.md, FRONTEND.md, and docs/api/applications.md.

Build the Executive Application Review screen for Step C7 at `/exec/applications` (replacing the placeholder in `client/src/App.jsx`):
- Features:
  1. Statistics cards loaded from `GET /api/applications/statistics?campaignId=campaign_001` (counts must read `0` in `MOCK_MODE=empty`).
  2. Search (debounced/cancelled so typing does not spam requests), filter by `status` and `positionId`, sort (`sortBy`, `order`), pagination (`page`, `limit`), and CSV export (`GET /api/applications/export?campaignId=campaign_001`).
  3. Application table loaded from `GET /api/applications` wrapped in `.table-scroll` so there is zero horizontal page scroll at 360px.
  4. Application Detail Drawer positioned beside the list on wide screens (and stacked cleanly on narrow screens — never covering the list) loading `GET /api/applications/{applicationId}`:
     - Shows applicant info, motivation statement, CV download/view link (`/api/applications/{applicationId}/cv`), and an `internalNotes` textarea with `<label>`.
     - `Shortlist Candidate` and `Reject` buttons call `PATCH /api/applications/{applicationId}/screening`, updating ONLY that application in the list and statistics without reloading the page (A01 and A02 must remain independent).
     - Closing the drawer preserves the current search, filter, sort, and pagination state.
  5. `Continue to Interview Scheduling` link (`/exec/schedule/campaign_001`) enabled once at least one application is `SHORTLISTED`.

Constraints:
- Call ONLY endpoints in `docs/api/applications.md` via `apiRequest` (relative `/api` paths only). Stop and report if anything is missing; do NOT edit `docs/api/` or `mock/`.
- No hardcoded applications or counts, no "verified" text, no new dependencies, and follow all PA#2 semantic/responsive rules.

How done is checked:
- Open `/exec/applications` directly as `exec` and test all four mock modes (`normal`, `slow`, `error` + Retry, `empty`).
- Verify `A01` and `A02` stay independent when shortlisting/rejecting, filters stay intact when closing the drawer, and mock request logs show no duplicate/unthrottled requests.
- Verify 360px, 768px, and 1280px layouts, W3C HTML validity on rendered DOM, and `git diff docs/api mock`.
```
