# ClubFlow – Backend Development Convention (PA#4)

**Status:** Mandatory team-wide conventions  
**Stack:** Node.js, Express.js, PostgreSQL, JWT  
**Applies to:** All three backend contributors

## Purpose

This document defines shared backend rules so that independently implemented modules remain compatible. All contributors must follow the same database conventions, user model, authentication flow, authorization middleware, API response format, and transaction practices.

The existing `docs/api/` contract is the source of truth for endpoint paths, HTTP methods, request fields, response fields, status codes, and business behavior. These conventions standardize implementation details; they do not authorize changing the API contract.

## 0. General Rules

1. Follow the existing API contract in `docs/api/`.
2. Use PostgreSQL by default. The application must connect through `DATABASE_URL`.
3. Read configuration from environment variables. Never hardcode secrets or credentials.
4. Keep route handlers thin: routes → middleware → controllers → services → repositories.
5. Put business rules in services, not in route handlers or React components.
6. Put SQL/database access in repositories. Do not duplicate SQL across controllers.
7. Validate all untrusted input on the server.
8. Enforce authentication, authorization, and business rules on the server. Hiding a frontend button is not access control.
9. Use parameterized SQL queries. Never concatenate user input into SQL statements.
10. Communicate shared schema or contract changes to the whole team before implementing them.

Suggested environment variables:

```env
DATABASE_URL=
JWT_SECRET=
JWT_EXPIRES_IN=1h
UPLOAD_DIR=uploads
PORT=3000
```

Do not commit `.env`, credentials, uploaded files, or production secrets. Commit `.env.example` with variable names and safe placeholder values only.

---

## 1. Database Schema and Naming Conventions

### 1.1 Database rules

- PostgreSQL is the default database.
- All connections must use `process.env.DATABASE_URL`.
- Manage schema changes through version-controlled migrations.
- Do not create or modify shared tables independently without notifying the team.
- Use database constraints to protect data integrity, not just application-level checks.
- Define foreign-key deletion behavior deliberately (`RESTRICT`, `CASCADE`, or `SET NULL`) according to the business relationship.
- Store timestamps as `TIMESTAMPTZ` in UTC.
- Use transactions for operations that must succeed or fail as one unit.

### 1.2 Naming conventions

| Element | Convention | Example |
|---|---|---|
| Tables | plural `snake_case` | `users`, `campaigns` |
| Columns | `snake_case` | `created_at` |
| Primary key | `id` | `id` |
| Foreign key | referenced entity + `_id` | `user_id` |
| Index | `idx_<table>_<columns>` | `idx_users_email` |
| Unique constraint | `uq_<table>_<columns>` | `uq_users_email` |
| Boolean column | `is_` / `has_` where natural | `is_active` |
| Timestamp | `_at` suffix | `updated_at` |

### 1.3 Shared table conventions

Where appropriate, tables should use:

- UUID primary keys.
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- Explicit foreign keys and appropriate `NOT NULL`, `UNIQUE`, and `CHECK` constraints.
- Indexes for frequently filtered, joined, or sorted columns.

Example only (adapt fields and role values to the actual contract and brief):

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Do not assume this example is the complete ClubFlow schema. The team must agree on all shared tables, relationships, enums/status values, and constraints before feature implementation.

### 1.4 Migrations

- Every schema change must be represented by a migration.
- Migrations must be committed to Git.
- Do not rely on manually changing a local database.
- Migrations should be safe to run in a clean environment and should have a documented order.
- Coordinate changes to shared tables to avoid conflicting migrations.

---

## 2. User Storage and Retrieval

### 2.1 Single source of truth

The `users` table is the authoritative source for user identity, account status, and role. Do not maintain separate, conflicting copies of user identity in feature modules.

The exact columns must match the project requirements. A typical user record contains:

| Field | Purpose |
|---|---|
| `id` | Unique user identifier |
| `email` | Unique login identifier |
| `password_hash` | Password hash; never expose |
| `full_name` | User's display name |
| `role` | `APPLICANT`, `EXECUTIVE`, or `INTERVIEWER`, according to the contract |
| `created_at` | Account creation time |
| `updated_at` | Last update time |
| account status field | Whether the account is active, if required by the brief |

### 2.2 Password handling

1. Never store plaintext passwords.
2. Hash passwords with an established password-hashing library such as Argon2id or bcrypt.
3. Verify passwords using the library's verification function.
4. Never return password hashes in API responses.
5. Never log passwords, password hashes, access tokens, or secrets.
6. Do not implement a custom password-hashing algorithm.

### 2.3 Repository pattern

All user database access must go through a shared user repository. Other modules must not reimplement user SQL queries.

Example interface:

```javascript
// repositories/user.repository.js

export async function findUserById(id) {
  // Return the user record or null.
}

export async function findUserByEmail(email) {
  // Return the user record or null.
}

export async function createUser(userData) {
  // Insert and return the created user.
}

export async function updateUser(id, data) {
  // Update and return the updated user.
}
```

Use parameterized queries and select only the fields needed by each operation.

### 2.4 Safe user object

After authentication, expose a consistent, sanitized user object to application code:

```javascript
{
  id: "uuid",
  email: "user@example.com",
  fullName: "Example User",
  role: "APPLICANT"
}
```

Never attach `password_hash` or other secrets to `req.user`. If account status is needed for authorization, load and check it securely.

---

## 3. JWT Authentication

### 3.1 Token creation

- Use a shared authentication utility for signing and verifying JWTs.
- Read the signing secret from `JWT_SECRET`.
- Require a strong, randomly generated secret outside development.
- Set an explicit expiration using `JWT_EXPIRES_IN`.
- Use the standard `sub` claim for the user's ID.
- Include only necessary claims. Do not put passwords, sensitive personal data, or confidential application data in a JWT.
- Do not log tokens.

Example payload:

```javascript
{
  sub: user.id,
  role: user.role
}
```

The role claim may be used as a hint, but current account status and authorization-sensitive role information should be checked against the database so that changed or revoked permissions take effect.

### 3.2 Token transport

Protected requests use:

```http
Authorization: Bearer <jwt>
```

The login response must follow the existing API contract. If the contract does not define a format, agree on one shared format before implementation, for example:

```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "fullName": "Example User",
      "role": "APPLICANT"
    }
  }
}
```

### 3.3 Authentication middleware

All protected endpoints must use the same shared authentication middleware.

Responsibilities:

1. Read the `Authorization` header.
2. Require the `Bearer` scheme.
3. Verify the token signature and expiration.
4. Validate the token subject.
5. Load the current user from the database.
6. Reject missing, deleted, or disabled accounts.
7. Attach a sanitized user object to `req.user`.
8. Call `next()` only after successful authentication.

Expected behavior:

- Missing token → `401 Unauthorized`.
- Malformed, invalid, or expired token → `401 Unauthorized`.
- Token subject does not identify an active user → `401 Unauthorized`.

Do not trust a user ID, email, or role supplied in the request body to identify the authenticated user.

---

## 4. API Response and Error Response Structure

### 4.1 Contract takes precedence

The existing API contract in `docs/api/` defines the externally observable API. Preserve its exact:

- Endpoint paths and HTTP methods.
- Request and response field names.
- Required and optional fields.
- HTTP status codes.
- Error behavior and business semantics.

Do not change response shapes just to match this document. If the contract is ambiguous or inconsistent, discuss and resolve it as a team, update the contract first, and then update the implementation and tests.

### 4.2 Consistency

For endpoints whose response format is not already specified, use one agreed structure. Example success response:

```json
{
  "success": true,
  "data": {
    "id": "uuid"
  }
}
```

Example error response:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields.",
    "details": [
      {
        "field": "email",
        "message": "A valid email address is required."
      }
    ]
  }
}
```

Do not add, remove, or rename fields where doing so would violate the existing contract.

### 4.3 HTTP status codes

Use the status codes required by the contract. As a general convention when the contract leaves a choice:

| Status | Meaning |
|---|---|
| `200 OK` | Successful read or update |
| `201 Created` | Resource successfully created |
| `204 No Content` | Successful operation with no response body |
| `400 Bad Request` | Malformed request or invalid input |
| `401 Unauthorized` | Missing or invalid authentication |
| `403 Forbidden` | Authenticated user lacks permission |
| `404 Not Found` | Resource does not exist or is not accessible under the contract |
| `409 Conflict` | Duplicate or conflicting state |
| `413 Payload Too Large` | Upload/request exceeds size limit |
| `415 Unsupported Media Type` | Unsupported content type |
| `422 Unprocessable Content` | Semantically invalid request, if used by the contract |
| `500 Internal Server Error` | Unexpected server failure |

### 4.4 Error handling rules

- Use a shared error-handling middleware.
- Do not expose stack traces, SQL errors, filesystem paths, secrets, or internal implementation details to clients.
- Log unexpected errors on the server with a safe request identifier where practical.
- Return stable, documented error codes for expected failures.
- Validate input before executing business operations.
- Avoid returning different error details that leak whether a protected resource exists, where that would create an information-disclosure risk.

---

## 5. Middleware and Role-Based Authorization

### 5.1 Roles

The application has three roles:

- `APPLICANT`
- `EXECUTIVE`
- `INTERVIEWER`

Use the exact role identifiers required by the existing contract. Do not create alternative spellings or role names in individual modules.

### 5.2 Shared middleware

Use shared middleware for authentication and role authorization rather than writing role checks independently in every controller.

Example:

```javascript
router.get(
  "/some-protected-resource",
  authenticateToken,
  authorizeRoles("EXECUTIVE"),
  controller
);
```

The function names are illustrative; the team should implement one shared, consistent interface.

### 5.3 Authorization rules

1. Authentication establishes who the requester is.
2. Authorization determines whether that user may perform the requested action.
3. Every protected endpoint must enforce authorization on the server.
4. Check resource ownership and scope, not only the user's role.
5. Never trust `userId`, `role`, `ownerId`, or similar permission-related values from the request body without validating them against the authenticated user and database.
6. A user must not access another user's private applications, CVs, interview details, or other protected records unless the brief explicitly grants that access.
7. Executive and Interviewer permissions must be limited to the actions and resources assigned to them by the brief.
8. Apply authorization to file downloads and uploads as well as ordinary JSON endpoints.

### 5.4 Expected outcomes

- Unauthenticated request to a protected endpoint → `401`.
- Authenticated user with an insufficient role → `403`.
- User attempting to access a resource outside their permitted scope → reject according to the contract, normally `403` or `404`.
- Valid role and permitted resource access → continue.

Do not treat frontend route guards or hidden UI controls as security controls.

---

## 6. Database Transactions for Multi-Table Operations

### 6.1 When transactions are required

Use a database transaction whenever one logical operation modifies multiple related records and partial completion would leave inconsistent data.

Examples may include:

- Creating an application and its related records.
- Assigning an interviewer and updating interview scheduling records.
- Publishing results and updating related application statuses.
- Confirming a schedule while resolving or recording conflicts.
- Creating a resource together with required audit or relationship records.

The exact transaction boundaries must follow the ClubFlow business rules.

### 6.2 Transaction rules

1. Begin the transaction before the first related write.
2. Execute all writes using the same database client/connection.
3. Commit only after every required operation succeeds.
4. Roll back if any operation fails.
5. Always release the database client in a `finally` block.
6. Do not mix queries from a transaction with queries issued through a separate pooled connection.
7. Keep transactions as short as practical.
8. Handle unique-constraint and foreign-key errors consistently.
9. Consider row-level locking or appropriate isolation when concurrent requests could cause double booking, duplicate assignment, or lost updates.

### 6.3 Example using `pg`

```javascript
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // All related queries must use this client.
  // Example:
  // const application = await client.query(...);
  // await client.query(...);

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
}
```

This is a structural example, not a complete business operation. Implement the actual queries and validation in the relevant service/repository layer.

### 6.4 Concurrency

For scheduling, assignment, and other conflict-sensitive operations:

- Do not rely only on checking availability before writing; another request may change the data between the check and the write.
- Enforce critical uniqueness or exclusion rules in the database where possible.
- Use transactions and suitable row locks or constraints to prevent concurrent requests from creating invalid states.
- Convert expected conflicts into the contract-defined error response, commonly `409 Conflict`.
- Add tests that simulate or verify conflicting operations.

---

## 7. Project Structure and Ownership

Use a shared structure such as:

```text
server/
├── src/
│   ├── config/
│   │   └── database.js
│   ├── controllers/
│   ├── services/
│   ├── repositories/
│   ├── routes/
│   ├── middleware/
│   │   ├── auth.middleware.js
│   │   ├── role.middleware.js
│   │   └── error.middleware.js
│   ├── validators/
│   ├── utils/
│   └── app.js
├── migrations/
├── tests/
│   ├── auth/
│   ├── api/
│   ├── security/
│   └── integration/
├── .env.example
└── package.json
```

### Layer responsibilities

| Layer | Responsibility |
|---|---|
| Routes | Map HTTP methods/paths to middleware and controllers |
| Middleware | Authentication, authorization, validation, request-level concerns |
| Controllers | Read request data, call services, send contract-compliant responses |
| Services | Implement business rules and coordinate transactions |
| Repositories | Execute parameterized database queries |
| Validators | Validate request shape and input constraints |
| Config | Initialize shared infrastructure such as the database pool |

### Collaboration rules

- Agree on shared interfaces before parallel implementation.
- Do not modify another member's module or shared schema without coordination.
- Keep commits focused and use the team's agreed branch/PR workflow.
- If an endpoint requires a contract change, update `docs/api/` first and notify all members.
- Do not silently introduce new response formats, status values, role names, or database columns.

---

## 8. Testing Requirements

Each contributor is responsible for tests covering their endpoints and business rules.

At minimum, test:

- Successful requests.
- Missing and invalid input.
- Unauthenticated requests.
- Wrong-role requests.
- Resource ownership and access restrictions.
- Missing resources.
- Duplicate/conflicting operations.
- Database failures where practical.
- Multi-table transaction rollback.
- Persistence across server restarts.
- Contract-compliant response fields and status codes.

The team must also:

1. Run the supplied `contract-check.mjs` against the real Express server.
2. Run the existing frontend against Express instead of the mock.
3. Test the three roles: Applicant, Executive, and Interviewer.
4. Test all eleven main-flow steps (C1–C11).
5. Add regression tests for the five security cases S1–S5 specified by the PA#4 rubric.
6. Test from a clean environment using the submission instructions.

Passing the contract checker does not replace business-rule or security testing.

---

## 9. Definition of Done

A backend feature is complete only when:

- [ ] Its endpoint matches `docs/api/`.
- [ ] Input is validated on the server.
- [ ] Authentication is applied when required.
- [ ] Role and resource-level authorization are enforced.
- [ ] Business rules are implemented on the server.
- [ ] Database access uses the shared repository conventions.
- [ ] Multi-table writes use transactions where required.
- [ ] Success and error responses match the contract.
- [ ] Automated tests cover success and relevant failure cases.
- [ ] No secrets or sensitive data are exposed in responses or logs.
- [ ] The feature works with the real frontend and database.

## 10. Final Team Agreement

These conventions are mandatory for all contributors. The existing API contract and the official ClubFlow brief take precedence whenever they define a specific behavior.

If a rule, schema field, endpoint, role permission, or response is unclear:

1. Raise the question with the team.
2. Agree on one implementation.
3. Update the relevant contract or shared documentation first if externally observable behavior changes.
4. Implement consistently across all affected modules.
5. Add or update tests to prove the agreed behavior.

**Do not make unilateral changes to shared architecture or API behavior.**
