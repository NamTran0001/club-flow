# Campaigns API

## 1. Overview

Campaign configuration, position management, interview slot definitions, and lifecycle transitions (`DRAFT` -> `OPEN` -> `CLOSED` -> `CONFIRMED`).

Base path: `/api`.

### Campaign statuses

| Status | Meaning |
|---|---|
| `DRAFT` | Being configured by the Executive; not visible to applicants. |
| `OPEN` | Published and accepting applications within the opening/closing window. |
| `CLOSED` | Application period ended; ready for final schedule confirmation. |
| `CONFIRMED` | Interview schedule approved; campaign, positions, and applications are read-only. |

---

## 2. List publicly visible campaigns

**Endpoint:** `GET /api/campaigns`  
**Access:** Public

| Query | Type | Required | Rules |
|---|---|---:|---|
| `status` | string | No | `OPEN` or `CLOSED`. |
| `page` | integer | No | 1 or more; default 1. |
| `limit` | integer | No | 1–100; default 10. |

Visitors only receive campaigns whose status is `OPEN` or `CONFIRMED`.
The `status` query parameter is applied within this public visibility rule.
For example, a visitor requesting `status=DRAFT` receives an empty result,
not draft campaign data.

Authenticated Executives may use this endpoint to browse all campaigns,
including drafts. The same pagination and filtering rules apply.

### Example

```http
GET /api/campaigns?page=1&limit=10
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": [
    {
      "id": "campaign_001",
      "name": "Tuyển thành viên CLB Công nghệ thông tin 2026",
      "clubName": "CLB Công nghệ thông tin",
      "description": "Tìm kiếm thành viên cho các ban Nội dung, Truyền thông và Kỹ thuật.",
      "applicationStartDate": "2026-10-15T00:00:00+07:00",
      "applicationEndDate": "2026-10-30T23:59:59+07:00",
      "interviewDate": "2026-11-05",
      "status": "OPEN",
      "instructions": "Nộp CV PDF tối đa 5 MB, thư động lực tối đa 300 từ và chọn khung giờ phỏng vấn.",
      "positions": [
        {
          "id": "position_001",
          "campaignId": "campaign_001",
          "department": "Ban Nội dung",
          "name": "Content Creator",
          "quota": 2,
          "description": "Viết nội dung và kế hoạch truyền thông.",
          "requirements": "Viết tiếng Việt rõ ràng."
        },
        {
          "id": "position_002",
          "campaignId": "campaign_001",
          "department": "Ban Truyền thông",
          "name": "Communications Officer",
          "quota": 3,
          "description": "Điều phối kênh truyền thông của câu lạc bộ.",
          "requirements": "Có kinh nghiệm quản lý fanpage là lợi thế."
        },
        ...
      ]
    },
    ...
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 2,
    "totalPages": 1
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid query parameter. |

---

## 3. Read one campaign

**Endpoint:** `GET /api/campaigns/{campaignId}`

**Access:** Public

Returns full campaign details, instructions, the campaign `interviewDate`, and its `positions` array. The shared slot duration is selected during schedule generation; it is not a campaign field.

### Example

```http
GET /api/campaigns/campaign_001
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": {
    "id": "campaign_001",
    "name": "Tuyển thành viên CLB Công nghệ thông tin 2026",
    "clubName": "CLB Công nghệ thông tin",
    "description": "Tìm kiếm thành viên cho các ban Nội dung, Truyền thông và Kỹ thuật.",
    "applicationStartDate": "2026-10-15T00:00:00+07:00",
    "applicationEndDate": "2026-10-30T23:59:59+07:00",
    "instructions": "Nộp CV PDF tối đa 5 MB, thư động lực tối đa 300 từ và chọn khung giờ phỏng vấn.",
    "interviewDate": "2026-11-05",
    "status": "OPEN",
    "positions": [
      {
        "id": "position_001",
        "campaignId": "campaign_001",
        "department": "Ban Nội dung",
        "name": "Content Creator",
        "quota": 2,
        "description": "Viết nội dung và kế hoạch truyền thông.",
        "requirements": "Viết tiếng Việt rõ ràng."
      },
      {
        "id": "position_002",
        "campaignId": "campaign_001",
        "department": "Ban Truyền thông",
        "name": "Communications Officer",
        "quota": 3,
        "description": "Điều phối kênh truyền thông của câu lạc bộ.",
        "requirements": "Có kinh nghiệm quản lý fanpage là lợi thế."
      },
      ...
    ]
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `404` | `CAMPAIGN_NOT_FOUND` | No campaign has that id. |

---

## 4. Create a draft campaign

**Endpoint:** `POST /api/campaigns`

**Access:** Executive only

**Content-Type:** `application/json`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | Yes | 1–150 characters. |
| `clubName` | string | Yes | 1–120 characters. |
| `description` | string | No | Up to 1000 characters; defaults to an empty string. |
| `applicationStartDate` | string | Yes | ISO 8601 timestamp. |
| `applicationEndDate` | string | Yes | Must be strictly after `applicationStartDate`. |
| `interviewDate` | string | Yes | `YYYY-MM-DD`, after the application end date. |
| `instructions` | string | No | Up to 1000 characters; defaults to an empty string. |
| `positions` | array | Yes | At least one position; each position requires `name`, `department` and integer `quota` 1–100. `description` and `requirements` default to empty strings. |

### Example — valid draft creation

```http
POST /api/campaigns
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "name": "Tuyển thành viên đợt 2 năm 2026",
  "clubName": "CLB Công nghệ thông tin",
  "description": "Tuyển bổ sung nhân sự cho học kỳ 2.",
  "applicationStartDate": "2026-12-01T00:00:00+07:00",
  "applicationEndDate": "2026-12-15T23:59:59+07:00",
  "interviewDate": "2026-12-20",
  "instructions": "Nộp CV PDF tối đa 5 MB và thư động lực tối đa 300 từ.",
  "positions": [
    {
      "name": "Design & Media",
      "department": "Media & Communications",
      "quota": 2,
      "description": "Thiết kế ấn phẩm truyền thông cho các sự kiện.",
      "requirements": "Biết sử dụng Figma hoặc Canva."
    }
  ]
}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "success": true,
  "message": "Campaign created successfully",
  "data": {
    "id": "campaign_003",
    "name": "Tuyển thành viên đợt 2 năm 2026",
    "clubName": "CLB Công nghệ thông tin",
    "description": "Tuyển bổ sung nhân sự cho học kỳ 2.",
    "applicationStartDate": "2026-12-01T00:00:00+07:00",
    "applicationEndDate": "2026-12-15T23:59:59+07:00",
    "interviewDate": "2026-12-20",
    "instructions": "Nộp CV PDF tối đa 5 MB và thư động lực tối đa 300 từ.",
    "status": "DRAFT",
    "positions": [
      {
        "id": "position_301",
        "campaignId": "campaign_003",
        "name": "Design & Media",
        "department": "Media & Communications",
        "quota": 2,
        "description": "Thiết kế ấn phẩm truyền thông cho các sự kiện.",
        "requirements": "Biết sử dụng Figma hoặc Canva."
      }
    ]
  }
}
```

### Example — validation error (impossible dates)

```http
POST /api/campaigns
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "name": "",
  "clubName": "CLB Công nghệ thông tin",
  "description": "Mô tả",
  "applicationStartDate": "2026-12-15T00:00:00+07:00",
  "applicationEndDate": "2026-12-01T23:59:59+07:00",
  "interviewDate": "2026-12-20",
  "instructions": "Nộp CV",
  "positions": [
    {"name": "Design & Media", "department": "Media & Communications", "quota": 2}
  ]
}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "success": false,
  "message": "Invalid campaign data",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": {
      "name": "Campaign name is required",
      "applicationEndDate": "Must be after applicationStartDate"
    }
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Missing required fields, invalid date order, or no valid positions. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |

---

## 5. Update a draft campaign

**Endpoint:** `PATCH /api/campaigns/{campaignId}`

**Access:** Executive only

**Content-Type:** `application/json`

Updates campaign details. The shared schedule duration is supplied to the schedule API.

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | No | 1–150 characters. |
| `description` | string | No | 1–1000 characters. |
| `applicationStartDate` | string | No | ISO 8601 timestamp. |
| `applicationEndDate` | string | No | Must be after `applicationStartDate`. |
| `instructions` | string | No | 1–1000 characters. |
| `interviewDate` | string | No | `YYYY-MM-DD`, must be after `applicationEndDate`. |

### Example

```http
PATCH /api/campaigns/campaign_003
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "applicationEndDate": "2026-12-15T23:59:59+07:00"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Campaign updated successfully",
  "data": {
    "id": "campaign_003",
    "applicationEndDate": "2026-12-15T23:59:59+07:00",
    "status": "DRAFT",
    ...
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid field value or date order. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `CAMPAIGN_NOT_FOUND` | Campaign does not exist. |
| `409` | `CAMPAIGN_LOCKED` | Campaign is already `CONFIRMED` and read-only. |

---

## 6. Add a position to a draft campaign

**Endpoint:** `POST /api/campaigns/{campaignId}/positions`

**Access:** Executive only

**Content-Type:** `application/json`

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `department` | string | Yes | 1–100 characters. |
| `name` | string | Yes | 1–120 characters. |
| `quota` | integer | Yes | 1 or more. |
| `description` | string | Yes | 1–500 characters. |
| `requirements` | string | Yes | 1–500 characters. |

### Example

```http
POST /api/campaigns/campaign_003/positions
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "department": "Media & Communications",
  "name": "Design & Media",
  "quota": 2,
  "description": "Thiết kế ấn phẩm truyền thông cho các sự kiện.",
  "requirements": "Biết sử dụng Figma hoặc Canva."
}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "success": true,
    "message": "Position created successfully",
  "data": {
    "id": "position_103",
    "campaignId": "campaign_003",
    "department": "Media & Communications",
    "name": "Design & Media",
    "quota": 2,
    "description": "Thiết kế ấn phẩm truyền thông cho các sự kiện.",
    "requirements": "Biết sử dụng Figma hoặc Canva."
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Missing field or `quota < 1`. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `CAMPAIGN_NOT_FOUND` | Campaign does not exist. |
| `409` | `CAMPAIGN_LOCKED` | Campaign is `CONFIRMED`. |

---

## 7. Update a position

**Endpoint:** `PATCH /api/campaigns/{campaignId}/positions/{positionId}`

**Access:** Executive only

**Content-Type:** `application/json`

### Example

```http
PATCH /api/campaigns/campaign_003/positions/position_103
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{
  "quota": 3
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Position updated successfully",
  "data": {
      "id": "position_103",
      "quota": 3,
      ...
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid field value. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `POSITION_NOT_FOUND` | Position or campaign does not exist. |
| `409` | `CAMPAIGN_LOCKED` | Campaign is `CONFIRMED`. |

---

## 8. Interview slots

### List slots

**Endpoint:** `GET /api/campaigns/{campaignId}/slots`  
**Access:** Public for open/confirmed campaigns; Executive for drafts

```http
GET /api/campaigns/campaign_001/slots
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "data": [
    {"id": "slot_001", "campaignId": "campaign_001", "startTime": "2026-11-05T09:00:00+07:00", "endTime": "2026-11-05T09:20:00+07:00"},
    ...
  ]
}
```

### Create slots

**Endpoint:** `POST /api/campaigns/{campaignId}/slots`  
**Access:** Executive only  
**Content-Type:** `application/json`

The `slots` array must be nonempty. Each item must contain a valid
`startTime` and `endTime` on the campaign's `interviewDate`; intervals may not
overlap existing or other submitted slots.

```http
POST /api/campaigns/campaign_slots/slots
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{"slots": [{"startTime": "2026-12-20T09:20:00+07:00", "endTime": "2026-12-20T09:40:00+07:00"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "success": true,
  "message": "Interview slots created successfully",
  "data": [
    {"id": "…", "campaignId": "campaign_slots", "startTime": "2026-12-20T09:20:00+07:00", "endTime": "2026-12-20T09:40:00+07:00"}
  ]
}
```

### Delete an unused slot

**Endpoint:** `DELETE /api/campaigns/{campaignId}/slots/{slotId}`  
**Access:** Executive only

```http
DELETE /api/campaigns/campaign_slots/slots/slot_900
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"success": true, "message": "Interview slot deleted successfully"}
```

### Errors

| Status | Code | When |
|---:|---|---|
| `400` | `VALIDATION_ERROR` | Invalid or missing slots. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive or cannot view a draft. |
| `404` | `CAMPAIGN_NOT_FOUND` / `SLOT_NOT_FOUND` | Campaign or slot does not exist. |
| `409` | `SLOT_OVERLAP` / `CAMPAIGN_LOCKED` | Slot overlaps or campaign is not a draft. |

---

## 8. Delete a position with no applications

**Endpoint:** `DELETE /api/campaigns/{campaignId}/positions/{positionId}`

**Access:** Executive only

### Example

```http
DELETE /api/campaigns/campaign_003/positions/position_103
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Position deleted successfully"
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `POSITION_NOT_FOUND` | Position does not exist. |
| `409` | `POSITION_HAS_APPLICATIONS` | Position already has submitted applications or campaign is `CONFIRMED`. |

---

## 9. Publish a draft campaign

**Endpoint:** `POST /api/campaigns/{campaignId}/open`

**Access:** Executive only

Validates required fields, dates, and at least one position before changing status from `DRAFT` to `OPEN`.

### Example — fails when campaign has zero positions

```http
POST /api/campaigns/campaign_003/open
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Campaign opened successfully",
  "data": {
    "id": "campaign_003",
    "status": "OPEN"
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Missing required fields, invalid dates, or no positions. |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `CAMPAIGN_NOT_FOUND` | Campaign does not exist. |
| `409` | `INVALID_CAMPAIGN_STATE` | Campaign is already `OPEN`, `CLOSED`, or `CONFIRMED`. |

---

## 10. Close the application period

**Endpoint:** `POST /api/campaigns/{campaignId}/close`

**Access:** Executive only

Closes submissions (`OPEN` -> `CLOSED`) so the Executive can finalize schedule confirmation.

### Example

```http
POST /api/campaigns/campaign_001/close
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "message": "Campaign closed successfully",
  "data": {
    "id": "campaign_001",
    "status": "CLOSED"
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `CAMPAIGN_NOT_FOUND` | Campaign does not exist. |
| `409` | `INVALID_CAMPAIGN_STATE` | Campaign is already `CONFIRMED`. |

---

## 11. Confirm the schedule and lock the campaign

**Endpoint:** `POST /api/campaigns/{campaignId}/confirm`

**Access:** Executive only

Approves and confirms the interview schedule (Step C9). Refused if the campaign is still `OPEN`, if any application is still `PENDING`, or if any shortlisted application in the schedule is `UNASSIGNED` or in `CONFLICT`. Once confirmed, the campaign and schedule become read-only (`CONFIRMED`).

### Example — refused while conflicts or unassigned entries remain

```http
POST /api/campaigns/campaign_001/confirm
Authorization: Bearer {{token:exec}}
Content-Type: application/json

{"confirm": true}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{
  "success": false,
  "message": "Campaign cannot be confirmed while blockers remain.",
  "error": {
    "code": "CONFIRMATION_NOT_ALLOWED",
    "details": {
      "campaignId": "campaign_001",
      "campaignClosed": true,
      "dateMatches": false,
      "unreviewedApplications": ["A06", "A08"],
      "conflicts": [],
      "unassigned": ["A05"]
    }
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | No valid token. |
| `403` | `FORBIDDEN` | Caller is not an Executive. |
| `404` | `CAMPAIGN_NOT_FOUND` | Campaign does not exist. |
| `409` | `CONFIRMATION_NOT_ALLOWED` | The campaign is not closed, applications remain unreviewed, or shortlisted interviews remain unassigned or in conflict. |

---

The `CONFIRMATION_NOT_ALLOWED` response includes `details` describing the
blockers when the campaign is not ready.

## 12. Complete a campaign

**Endpoint:** `POST /api/campaigns/{campaignId}/complete`  
**Access:** Executive only

Marks a confirmed campaign as `COMPLETED`. The operation has no request body;
any body sent is ignored.

`COMPLETED` is a valid campaign status, but it is never set automatically just
because the schedule was confirmed or the interview date has passed. Only this
operation performs the transition.

### Rules checked before completion

1. The campaign is `CONFIRMED`.
2. Every schedule entry has status `COMPLETED`; no entry remains `PROPOSED`,
   `UNASSIGNED`, `CONFLICT` or `CONFIRMED`.
3. Every completed interview has a submitted assessment.
4. Every `SHORTLISTED` application has a recorded final result.
5. Every recorded final result has been published.

If a rule fails, the campaign stays `CONFIRMED` and the error describes the
remaining work. The campaign does not change when the request is refused.

### Success response

Once every blocker is cleared, the same request answers `200 OK` with:

```json
{
  "success": true,
  "message": "Campaign marked as completed",
  "data": {
    "id": "campaign_001",
    "status": "COMPLETED"
  }
}
```

### Example — refused because the campaign is not confirmed

```http
POST /api/campaigns/campaign_001/complete
Authorization: Bearer {{token:exec}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{
  "success": false,
  "message": "Only a confirmed campaign can be completed",
  "error": {
    "code": "CAMPAIGN_NOT_CONFIRMED"
  }
}
```

### Errors

| Status | Code | When |
| --- | --- | --- |
| `404` | `CAMPAIGN_NOT_FOUND` | Campaign does not exist. |
| `409` | `CAMPAIGN_NOT_CONFIRMED` | Campaign is not confirmed. |

---

## 13. Changes

| Date | Change | Why |
| --- | --- | --- |
| 2026-11-29 | Aligned campaign field names, create/update schemas, lifecycle examples, and slot CRUD examples with the frontend/mock (`applicationStartDate`, `applicationEndDate`; duration belongs to schedule generation). | Make examples executable against the PA#3 schema and cover every endpoint in the table. |
| 2026-11-26 | Aligned all 11 campaign endpoints, `{success, data}` response envelopes, status codes (`DRAFT`, `OPEN`, `CLOSED`, `CONFIRMED`), and IDs (`campaign_001`, `slot_001`) with `README.md` and `applications.md`. | Ensure `contract-check.mjs` passes all examples in alphabetical file order. |
