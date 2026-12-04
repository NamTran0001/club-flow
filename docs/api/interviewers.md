# Interviewers API

## 1. Overview

Interviewer profile lookup, position assignments, availability management (Step C4), and assigned confirmed interviews for Interviewers (Step C10).

Base path: `/api`.

### Rules
1. Interviewers are pre-created accounts (`INTERVIEWER` role) and never overlap with applicant names.
2. An Executive assigns each interviewer to one or more positions in the campaign and configures their available time slots.
3. An Interviewer can only read their own assignments, their own availability, and their own confirmed interviews (plus the CVs attached to those assigned applications).

---

## 2. List interviewers

**Endpoint:** `GET /api/interviewers`  
**Access:** Executive only

| Query | Type | Required | Rules |
|---|---|---:|---|
| `campaignId` | string | No | Filter assignments and availability by campaign. |

When `campaignId` is provided, only assignments belonging to that campaign
are considered. When both `campaignId` and `positionId` are provided, the
interviewer must be assigned to that specific position in that campaign.

### Example

```http
GET /api/interviewers?campaignId=campaign_001
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": [
    {
      "id": "u-int-content",
      "fullName": "Phan Minh Đức",
      "email": "int-content@clubflow.test",
      "role": "INTERVIEWER",
      "assignments": [{"campaignId": "campaign_001", "positionIds": ["position_001"]}]
    },
    {
      "id": "u-int-comms",
      "fullName": "Trần Thanh Tùng",
      "email": "int-comms@clubflow.test",
      "role": "INTERVIEWER",
      "assignments": [{"campaignId": "campaign_001", "positionIds": ["position_002"]}]
    },
    ...
  ],
  "pagination": {"page": 1, "limit": 10, "totalItems": 3, "totalPages": 1}
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |

---

## 3. Read the caller's position assignments

**Endpoint:** `GET /api/interviewers/me/assignments`

**Access:** Interviewer only

### Example

```http
GET /api/interviewers/me/assignments
Authorization: Bearer {{token:int-content}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": [
    {
      "campaignId": "campaign_001",
      "campaignName": "Tuyển thành viên CLB Công nghệ thông tin 2026",
      "positions": [{"id": "position_001", "name": "Content Creator", "department": "Ban Nội dung"}]
    }
  ]
}
```

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Interviewer. |

---

## 4. Read the caller's confirmed interviews

**Endpoint:** `GET /api/interviewers/me/interviews`

**Access:** Interviewer only

Returns only the confirmed interviews assigned to the signed-in Interviewer (Step C10), with links to read/download each assigned applicant's CV (internal screening notes are excluded).

### Example

```http
GET /api/interviewers/me/interviews
Authorization: Bearer {{token:int-comms}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": [
    {
      "id": "interview_101",
      "applicationId": "application_101",
      "campaignId": "campaign_002",
      "applicant": {
        "fullName": "Lê Thu Hà",
        "studentId": "24120103"
      },
      "positionId": "position_101",
      "positionName": "Content Creator",
      "startTime": "2025-11-05T09:00:00+07:00",
      "endTime": "2025-11-05T09:20:00+07:00",
      "room": {"id": "room_a", "name": "Phòng A"},
      "status": "COMPLETED"
    },
    {
      "id": "interview_100",
      "applicationId": "application_100",
      "campaignId": "campaign_002",
      "applicant": {
        "fullName": "Nguyễn Minh Anh",
        "studentId": "24120101"
      },
      "positionId": "position_101",
      "positionName": "Content Creator",
      "startTime": "2025-11-05T09:20:00+07:00",
      "endTime": "2025-11-05T09:40:00+07:00",
      "room": {"id": "room_a", "name": "Phòng A"},
      "status": "COMPLETED"
    }
  ],
  "pagination": {"page": 1, "limit": 10, "totalItems": 2, "totalPages": 1}
}
```

### Rules

1. The target user must have the `INTERVIEWER` role.
2. Every supplied position must belong to the specified campaign.
3. The operation replaces only the assignments for the supplied
   `campaignId`; assignments in other campaigns are preserved.
4. Assignments cannot be changed after the campaign schedule has been
   confirmed.
5. The operation must not silently remove an interviewer from an already
   confirmed interview.

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Interviewer. |

---

## 5. Read one interviewer

**Endpoint:** `GET /api/interviewers/{interviewerId}`

**Access:** Executive · Interviewer own

### Example

```http
GET /api/interviewers/u-int-content
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": {
    "id": "u-int-content",
      "fullName": "Phan Minh Đức",
      "email": "int-content@clubflow.test",
      "role": "INTERVIEWER",
      "assignments": [{"campaignId": "campaign_001", "positionIds": ["position_001"]}]
  }
}
```

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Interviewer trying to read another interviewer's profile. |
| `404` | `INTERVIEWER_NOT_FOUND` | No interviewer has that id. |

---

## 6. Replace an interviewer's position assignments

**Endpoint:** `PUT /api/interviewers/{interviewerId}/positions`

**Access:** Executive only

**Content-Type:** `application/json`

Replaces all availability intervals for the specified interviewer and
campaign. Availability in other campaigns remains unchanged.

### Request body

| Field | Type | Required | Rules |
|---|---|---|---|
| `campaignId` | string | Yes | Must exist and not be `CONFIRMED`. |
| `positionIds` | array of string | Yes | At least 1 valid position id in the campaign. |

### Example

```http
PUT /api/interviewers/u-int-content/positions
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "campaignId": "campaign_001",
  "positionIds": ["position_001"]
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Interviewer position assignments updated",
  "data": {
    "interviewerId": "u-int-content",
    "campaignId": "campaign_001",
    "positionIds": ["position_001"]
  }
}
```

### Rules

1. Every interval must have a valid ISO 8601 timestamp with timezone offset.
2. Every interval must fall on the campaign's `interviewDate`.
3. `startTime` must be before `endTime`.
4. Intervals in the same request must not overlap.
5. The replacement must be validated against confirmed interviews. It must
   not remove availability required by a confirmed interview.
6. The operation is allowed only before the campaign schedule is confirmed.

### Errors

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | `positionIds` is empty or contains an invalid position id. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `INTERVIEWER_NOT_FOUND` | Interviewer does not exist. |
| `409` | `CAMPAIGN_LOCKED` | Campaign schedule is already `CONFIRMED`. |

---

## 7. Read availability

**Endpoint:** `GET /api/interviewers/{interviewerId}/availability`

**Access:** Executive · Interviewer own

| Query | Type | Required | Rules |
|---|---|---|---|
| `campaignId` | string | No | Filter by campaign; defaults to active campaign. |

### Example

```http
GET /api/interviewers/u-int-content/availability?campaignId=campaign_001
Authorization: Bearer {{token:int-content}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": [
    {
      "id": "availability_001",
      "interviewerId": "u-int-content",
      "campaignId": "campaign_001",
      "startTime": "2026-11-05T09:00:00+07:00",
      "endTime": "2026-11-05T11:00:00+07:00",
      "isAvailable": true
    },
    ...
  ]
}
```

### Errors

| Status | Code | When |
|---|---|---|
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Interviewer trying to read another interviewer's availability. |
| `404` | `INTERVIEWER_NOT_FOUND` | Interviewer does not exist. |

---

## 8. Replace availability for a campaign

**Endpoint:** `PUT /api/interviewers/{interviewerId}/availability`

**Access:** Executive only

**Content-Type:** `application/json`

| Field | Type | Required | Rules |
|---|---|---|---|
| `campaignId` | string | Yes | Must exist and not be `CONFIRMED`. |
| `slots` | array of object | Yes | Replacement intervals with `startTime` and `endTime` on the campaign interview date; intervals may not overlap. |

### Example

```http
PUT /api/interviewers/u-int-content/availability
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "campaignId": "campaign_001",
  "slots": [
    {"startTime": "2026-11-05T09:00:00+07:00", "endTime": "2026-11-05T11:00:00+07:00"},
    {"startTime": "2026-11-05T11:20:00+07:00", "endTime": "2026-11-05T12:00:00+07:00"}
  ]
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Interviewer availability updated successfully",
  "data": {
    "interviewerId": "u-int-content",
    "campaignId": "campaign_001",
    "slots": [
      {"id": "availability_001", "startTime": "2026-11-05T09:00:00+07:00", "endTime": "2026-11-05T11:00:00+07:00"},
      {"id": "availability_002", "startTime": "2026-11-05T11:20:00+07:00", "endTime": "2026-11-05T12:00:00+07:00"}
    ]
  }
}
```

### Errors

| Status | Code | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Unknown slot id or invalid payload. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `INTERVIEWER_NOT_FOUND` | Interviewer does not exist. |
| `409` | `CAMPAIGN_LOCKED` | Campaign schedule is already `CONFIRMED`. |

---

## 9. Common authorization rules

1. Only Executives can list all interviewers or change interviewer
   assignments and availability.
2. An Interviewer can read only their own profile, assignments, availability
   and assigned interviews.
3. An Interviewer can access an application only when it is attached to an
   interview assigned to them, subject to the Applications API authorization
   rules.
4. An Interviewer can submit or replace an assessment only for an interview
   assigned to them and only after that interview is marked `COMPLETED`.
5. The backend must enforce these restrictions. Hiding front-end controls
   does not replace authorization checks.

## 10. Changes

| Date | Change | Why |
|---|---|---|
| 2026-11-26 | Aligned all 7 interviewer endpoints (`GET /api/interviewers`, `/me/assignments`, `/me/interviews`, `/{interviewerId}`, `/positions`, `/availability`), `{success, data}` response envelopes, and IDs (`u-int-content`, `u-int-comms`, `slot_001`) with `README.md` and `auth.md`. | Ensure 100% endpoint table coverage and pass `contract-check.mjs`. |
