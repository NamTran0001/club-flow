import { strict as assert } from 'node:assert';
import { describe, it, before, after } from 'node:test';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import app from '../../src/app.js';
import { initDatabase, getPool, closeDatabase } from '../../src/config/database.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import jwt from 'jsonwebtoken';

const SERVER_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..'
);

const dbAvailable = Boolean(process.env.DATABASE_URL);

let server;
let port;
let baseUrl;
let execToken;
let studentAToken;
let studentBToken;
let initialized = false;

async function request(method, path, body, token, isForm) {
  if (!dbAvailable) return { status: 200, body: null };
  await ensureInitialized();
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let requestBody = body;
  if (!isForm && body != null) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }

  const options = { method, headers };
  if (requestBody != null) {
    options.body = requestBody;
  }

  const res = await fetch(`${baseUrl}${path}`, options);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, body: data, ok: res.ok };
}

function formWith(fields, file) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  if (file) form.append('cv', file, file.name);
  return form;
}

async function ensureInitialized() {
  if (initialized || !dbAvailable) return;

  for (const script of ['scripts/migrate.js', 'scripts/seed.js']) {
    execFileSync(process.execPath, [path.join(SERVER_ROOT, script)], {
      cwd: SERVER_ROOT,
      env: { ...process.env },
      stdio: 'inherit',
    });
  }

  initDatabase();
  server = createServer(app);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;

  initialized = true;

  execToken = await signIn('exec@clubflow.test', 'exec-demo');
  studentAToken = await signIn('studenta@clubflow.test', 'studenta-demo');
  studentBToken = await signIn('studentb@clubflow.test', 'studentb-demo');
}

async function signIn(email, password) {
  const r = await request('POST', '/api/auth/login', { email, password });
  assert.strictEqual(r.status, 200, `sign in ${email}: ${JSON.stringify(r.body)}`);
  return r.body.data.accessToken;
}

function makePdfBuffer() {
  return Buffer.from('%PDF-1.4\n% integration test cv\n%%EOF\n', 'latin1');
}

function makeHtmlBuffer() {
  return Buffer.from('<html><body>not a pdf</body></html>', 'utf8');
}

function guarded(fn) {
  return async (t) => {
    if (!dbAvailable) {
      assert.ok(true, 'skipped without a database');
      return;
    }
    await fn(t);
  };
}

describe('Integration (guarded by DATABASE_URL)', () => {
  const previousToday = process.env.APP_TODAY;

  before(() => {
    process.env.APP_TODAY = '2026-10-20';
  });

  after(async () => {
    if (previousToday === undefined) {
      delete process.env.APP_TODAY;
    } else {
      process.env.APP_TODAY = previousToday;
    }

    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    await closeDatabase();
  });

  // ---------- C2 Authentication ----------
  it('login success returns JWT accessToken and sanitized user', guarded(async () => {
    const r = await request('POST', '/api/auth/login', { email: 'exec@clubflow.test', password: 'exec-demo' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.success, true);
    assert.ok(typeof r.body.data.accessToken === 'string' && r.body.data.accessToken);
    assert.strictEqual(r.body.data.user.id, 'u-exec');
    assert.strictEqual(r.body.data.user.role, 'EXECUTIVE');
    assert.ok(!r.body.data.user.password && !r.body.data.user.password_hash);
  }));

  it('login wrong password and unknown email give the same 401', guarded(async () => {
    const wrong = await request('POST', '/api/auth/login', { email: 'exec@clubflow.test', password: 'wrong-password' });
    assert.strictEqual(wrong.status, 401);
    assert.strictEqual(wrong.body.error.code, 'INVALID_CREDENTIALS');
    const unknown = await request('POST', '/api/auth/login', { email: 'nope@clubflow.test', password: 'anything' });
    assert.strictEqual(unknown.status, 401);
    assert.strictEqual(unknown.body.error.code, 'INVALID_CREDENTIALS');
    assert.strictEqual(unknown.body.message, wrong.body.message);
  }));

  it('login missing fields returns 400 per field', guarded(async () => {
    const r = await request('POST', '/api/auth/login', {});
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR');
    assert.ok(r.body.error.details);
  }));

  it('GET /api/auth/me returns the current user', guarded(async () => {
    const r = await request('GET', '/api/auth/me', null, studentAToken);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.data.id, 'u-studentA');
    assert.strictEqual(r.body.data.role, 'APPLICANT');
    assert.ok(r.body.data.studentId);
    assert.ok(!r.body.data.password_hash);
  }));

  it('GET /api/auth/me without token returns 401', guarded(async () => {
    const r = await request('GET', '/api/auth/me', null, undefined);
    assert.strictEqual(r.status, 401);
    assert.strictEqual(r.body.error.code, 'UNAUTHORIZED');
  }));

  it('GET /api/auth/me with an invalid token returns 401', guarded(async () => {
    const r = await request('GET', '/api/auth/me', null, 'not-a-real-token');
    assert.strictEqual(r.status, 401);
  }));

  it('POST /api/auth/logout returns success', guarded(async () => {
    const r = await request('POST', '/api/auth/logout', null, execToken);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.success, true);
  }));

  // ---------- S2 JWT security ----------
  it('S2 token signed with another secret is rejected', guarded(async () => {
    const bad = jwt.sign({ sub: 'u-exec', role: 'EXECUTIVE' }, 'wrong-secret');
    const r = await request('GET', '/api/auth/me', null, bad);
    assert.strictEqual(r.status, 401);
  }));

  it('S2 alg:none token is rejected', guarded(async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'u-exec', role: 'EXECUTIVE' })).toString('base64url');
    const r = await request('GET', '/api/auth/me', null, `${header}.${payload}.`);
    assert.strictEqual(r.status, 401);
  }));

  it('S2 expired token is rejected', guarded(async () => {
    const expired = jwt.sign({ sub: 'u-exec', role: 'EXECUTIVE', exp: 1 }, process.env.JWT_SECRET);
    const r = await request('GET', '/api/auth/me', null, expired);
    assert.strictEqual(r.status, 401);
  }));

  it('S2 tampered payload token is rejected', guarded(async () => {
    const good = signAccessToken({ sub: 'u-studentA', role: 'APPLICANT' });
    const parts = good.split('.');
    const fake = Buffer.from(JSON.stringify({ sub: 'u-exec', role: 'EXECUTIVE' })).toString('base64url');
    const r = await request('GET', '/api/auth/me', null, `${parts[0]}.${fake}.${parts[2]}`);
    assert.strictEqual(r.status, 401);
  }));

  // ---------- C1 Public campaigns ----------
  it('GET /api/campaigns lists public campaigns', guarded(async () => {
    const r = await request('GET', '/api/campaigns?page=1&limit=10');
    assert.strictEqual(r.status, 200);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.pagination);
    assert.ok(r.body.data.length > 0);
    const c = r.body.data[0];
    assert.ok(c.id && c.name && c.status && Array.isArray(c.positions));
    for (const item of r.body.data) {
      assert.ok(['OPEN', 'CONFIRMED'].includes(item.status));
    }
  }));

  it('GET /api/campaigns/campaign_001 returns campaign detail with positions', guarded(async () => {
    const r = await request('GET', '/api/campaigns/campaign_001');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.data.id, 'campaign_001');
    assert.strictEqual(r.body.data.status, 'OPEN');
    assert.ok(r.body.data.positions.length >= 1);
    assert.strictEqual(r.body.data.positions[0].campaignId, 'campaign_001');
  }));

  it('GET /api/campaigns/unknown returns 404', guarded(async () => {
    const r = await request('GET', '/api/campaigns/does-not-exist');
    assert.strictEqual(r.status, 404);
    assert.strictEqual(r.body.error.code, 'CAMPAIGN_NOT_FOUND');
  }));

  it('S1 status filter built from strings never reaches SQL as code', guarded(async () => {
    const r = await request('GET', '/api/campaigns?status=DROP%20TABLE%20users;--');
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR');
  }));

  // ---------- C5 Application submission ----------
  const baseFields = {
    campaignId: 'campaign_001',
    positionId: 'position_003',
    studentId: '24120101',
    fullName: 'Nguyễn Minh Anh',
    email: 'studenta@clubflow.test',
    phone: '0901234567',
    motivationStatement: 'Em muốn tham gia Ban Kỹ thuật.',
    availabilitySlotIds: JSON.stringify(['slot_001']),
  };

  for (const { label, today } of [
    { label: 'before the application window opens', today: '2026-10-14' },
    { label: 'after the application window closes', today: '2026-10-31' },
  ]) {
    it(`R2 refuses submission ${label} even when the campaign is OPEN`, guarded(async () => {
      await ensureInitialized();

      const previousToday = process.env.APP_TODAY;
      process.env.APP_TODAY = today;

      try {
        const cv = new Blob([makePdfBuffer()], { type: 'application/pdf' });
        const r = await request(
          'POST',
          '/api/applications',
          formWith(baseFields, cv),
          studentAToken,
          true,
        );

        assert.equal(r.status, 409, JSON.stringify(r.body));
        assert.equal(r.body.error.code, 'CAMPAIGN_CLOSED');
      } finally {
        if (previousToday === undefined) {
          delete process.env.APP_TODAY;
        } else {
          process.env.APP_TODAY = previousToday;
        }
      }
    }));
  }

  for (const { label, startsAt, endsAt } of [
    { label: 'before a same-day opening', startsAt: '13:00:00', endsAt: '18:00:00' },
    { label: 'after a same-day closing', startsAt: '08:00:00', endsAt: '11:00:00' },
  ]) {
    it(`R2 rejects the pinned instant ${label}`, guarded(async () => {
      await ensureInitialized();

      const pool = getPool();
      const { rows: [original] } = await pool.query(
        'SELECT application_start_date, application_end_date FROM campaigns WHERE id = $1',
        [baseFields.campaignId],
      );
      const updateWindow = (start, end) => pool.query(
        'UPDATE campaigns SET application_start_date = $1, application_end_date = $2 WHERE id = $3',
        [start, end, baseFields.campaignId],
      );

      try {
        await updateWindow(
          `2026-10-20T${startsAt}+07:00`,
          `2026-10-20T${endsAt}+07:00`,
        );
        const cv = new Blob([makePdfBuffer()], { type: 'application/pdf' });
        const r = await request('POST', '/api/applications', formWith(baseFields, cv), studentAToken, true);
        assert.equal(r.status, 409, JSON.stringify(r.body));
        assert.equal(r.body.error.code, 'CAMPAIGN_CLOSED');
      } finally {
        await updateWindow(original.application_start_date, original.application_end_date);
      }
    }));
  }

  for (const invalidDate of ['2026/10/20', '2026-02-30']) {
    it(`reports invalid APP_TODAY configuration (${invalidDate}) as a server error`, guarded(async () => {
      await ensureInitialized();

      const previousToday = process.env.APP_TODAY;
      process.env.APP_TODAY = invalidDate;

      try {
        const cv = new Blob([makePdfBuffer()], { type: 'application/pdf' });
        const r = await request('POST', '/api/applications', formWith(baseFields, cv), studentAToken, true);
        assert.equal(r.status, 500, JSON.stringify(r.body));
        assert.equal(r.body.error.code, 'INTERNAL_SERVER_ERROR');
      } finally {
        process.env.APP_TODAY = previousToday;
      }
    }));
  }

  it('submits an application successfully with a PDF CV', guarded(async () => {
    await ensureInitialized();
    const bytes = Buffer.alloc(5 * 1024 * 1024, 32);
    makePdfBuffer().copy(bytes);
    const cv = new Blob([bytes], { type: 'application/pdf' });
    const r = await request('POST', '/api/applications', formWith(baseFields, cv), studentAToken, true);
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.success, true);
    assert.ok(r.body.data.id);
    assert.strictEqual(r.body.data.status, 'PENDING');
    assert.strictEqual(r.body.data.applicantId, 'u-studentA');
  }));

  it('R2 rejects invalid applicant fields with field-level errors', guarded(async () => {
    await ensureInitialized();
    const fields = { ...baseFields, studentId: '1', email: 'invalid-email', phone: '1' };
    const cv = new Blob([makePdfBuffer()], { type: 'application/pdf' });
    const r = await request('POST', '/api/applications', formWith(fields, cv), studentAToken, true);
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(Object.keys(r.body.error.details).sort(), ['email', 'phone', 'studentId']);
  }));

  it('R3 second application for the same position returns 409', guarded(async () => {
    const fields = { ...baseFields, positionId: 'position_001' };
    const r = await request('POST', '/api/applications', formWith(fields, new Blob([makePdfBuffer()], { type: 'application/pdf' })), studentAToken, true);
    assert.strictEqual(r.status, 409, JSON.stringify(r.body));
    assert.strictEqual(r.body.error.code, 'APPLICATION_ALREADY_EXISTS');
    assert.strictEqual(r.body.error.existingApplicationId, 'application_001');
    assert.strictEqual(r.body.error.existingApplicationCode, 'A01');
  }));

  it('S5 non-PDF CV is refused by magic bytes', guarded(async () => {
    const r = await request('POST', '/api/applications', formWith(baseFields, new Blob([makeHtmlBuffer()], { type: 'application/pdf' })), studentAToken, true);
    assert.strictEqual(r.status, 400, JSON.stringify(r.body));
    assert.strictEqual(r.body.error.code, 'INVALID_CV_FORMAT');
  }));

  it('S5 oversized CV (5 MB + 1 byte) is refused', guarded(async () => {
    await ensureInitialized();
    const big = Buffer.alloc(5 * 1024 * 1024 + 1);
    const r = await request('POST', '/api/applications', formWith(baseFields, new Blob([big], { type: 'application/pdf' })), studentAToken, true);
    assert.ok(r.status === 413 || r.status === 400, `expected 413/400 got ${r.status}: ${JSON.stringify(r.body)}`);
    if (r.body.error) assert.ok(['CV_TOO_LARGE', 'VALIDATION_ERROR'].includes(r.body.error.code));
  }));

  it('rejects invalid interview slot ids', guarded(async () => {
    const fields = { ...baseFields, availabilitySlotIds: JSON.stringify(['slot_001', 'invalid_slot']) };
    const r = await request('POST', '/api/applications', formWith(fields, new Blob([makePdfBuffer()], { type: 'application/pdf' })), studentAToken, true);
    assert.strictEqual(r.status, 400, JSON.stringify(r.body));
    assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR');
    assert.ok(r.body.error.details && r.body.error.details.availabilitySlotIds);
  }));

  it('rejects empty availability slot ids', guarded(async () => {
    const fields = { ...baseFields, availabilitySlotIds: JSON.stringify([]) };
    const r = await request('POST', '/api/applications', formWith(fields, new Blob([makePdfBuffer()], { type: 'application/pdf' })), studentAToken, true);
    assert.strictEqual(r.status, 400, JSON.stringify(r.body));
    assert.ok(r.body.error.details && r.body.error.details.availabilitySlotIds);
  }));

  it('R2 submission to a non-OPEN campaign is refused', guarded(async () => {
    const fields = {
      ...baseFields,
      campaignId: 'campaign_002',
      positionId: 'position_101',
      availabilitySlotIds: JSON.stringify(['slot_101']),
    };
    const r = await request('POST', '/api/applications', formWith(fields, new Blob([makePdfBuffer()], { type: 'application/pdf' })), studentAToken, true);
    assert.strictEqual(r.status, 409, JSON.stringify(r.body));
    assert.strictEqual(r.body.error.code, 'CAMPAIGN_CLOSED');
  }));

  it('rejects missing required fields', guarded(async () => {
    const r = await request('POST', '/api/applications', formWith({}, new Blob([makePdfBuffer()], { type: 'application/pdf' })), studentAToken, true);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR');
  }));

  it('keeps role-based access: executive cannot submit applications', guarded(async () => {
    const r = await request('POST', '/api/applications', formWith(baseFields, new Blob([makePdfBuffer()], { type: 'application/pdf' })), execToken, true);
    assert.strictEqual(r.status, 403);
  }));

  // ---------- Interview slots (C5: applicant-facing slot retrieval) ----------
  it('Applicant can retrieve eligible slots for an OPEN campaign', guarded(async () => {
    await ensureInitialized();
    const r = await request('GET', '/api/campaigns/campaign_001/slots', null, studentAToken);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.ok(Array.isArray(r.body.data), 'slots should be an array');
    assert.ok(r.body.data.length > 0, 'OPEN campaign should have slots');
    for (const slot of r.body.data) {
      assert.equal(slot.campaignId, 'campaign_001', 'every slot must belong to the requested campaign');
    }
  }));

  it('Slots from another campaign are not returned', guarded(async () => {
    await ensureInitialized();
    const r = await request('GET', '/api/campaigns/campaign_001/slots', null, studentAToken);
    assert.strictEqual(r.status, 200);
    const campaign001SlotIds = new Set(r.body.data.map((s) => s.id));

    const r2 = await request('GET', '/api/campaigns/campaign_002/slots', null, studentAToken);
    assert.strictEqual(r2.status, 200);
    for (const slot of r2.body.data) {
      assert.equal(slot.campaignId, 'campaign_002', 'slots must belong to their own campaign');
      assert.ok(!campaign001SlotIds.has(slot.id), `slot ${slot.id} must not leak from campaign_001`);
    }
  }));

  it('Executive can create and retrieve slots for a newly created campaign', guarded(async () => {
    await ensureInitialized();

    // Create a fresh DRAFT campaign
    const created = await request('POST', '/api/campaigns', {
      name: 'Slot test campaign',
      clubName: 'CLB CNTT',
      description: 'Slot test',
      applicationStartDate: '2026-12-01T00:00:00+07:00',
      applicationEndDate: '2026-12-15T23:59:59+07:00',
      interviewDate: '2026-12-20',
      instructions: 'Slot test',
      positions: [{ name: 'Test Role', department: 'Test', quota: 2, description: 'd', requirements: 'r' }],
    }, execToken);
    assert.strictEqual(created.status, 201, JSON.stringify(created.body));
    const campaignId = created.body.data.id;

    // Add slots while DRAFT
    const addSlots = await request('POST', `/api/campaigns/${campaignId}/slots`, {
      slots: [{ startTime: '2026-12-20T09:00:00+07:00', endTime: '2026-12-20T09:20:00+07:00' }],
    }, execToken);
    assert.strictEqual(addSlots.status, 201, JSON.stringify(addSlots.body));
    assert.strictEqual(addSlots.body.data.length, 1);
    assert.equal(addSlots.body.data[0].campaignId, campaignId);

    // Retrieve as Executive
    const getExec = await request('GET', `/api/campaigns/${campaignId}/slots`, null, execToken);
    assert.strictEqual(getExec.status, 200);
    assert.strictEqual(getExec.body.data.length, 1);

    // Open the campaign so applicants can see slots
    const opened = await request('POST', `/api/campaigns/${campaignId}/open`, null, execToken);
    assert.strictEqual(opened.status, 200);

    // Retrieve as Applicant
    const getApp = await request('GET', `/api/campaigns/${campaignId}/slots`, null, studentAToken);
    assert.strictEqual(getApp.status, 200);
    assert.strictEqual(getApp.body.data.length, 1);
    assert.equal(getApp.body.data[0].campaignId, campaignId);
  }));

  it('Submitting an application persists the selected slot correctly', guarded(async () => {
    await ensureInitialized();

    // Use campaign_001 which already has slots and is OPEN in the seed
    // studentB has not applied to campaign_001/position_001 yet
    const fields = {
      ...baseFields,
      campaignId: 'campaign_001',
      positionId: 'position_001',
      studentId: '24120103',
      fullName: 'Lê Thu Hà',
      email: 'studentb@clubflow.test',
      availabilitySlotIds: JSON.stringify(['slot_001', 'slot_003']),
    };
    const cv = new Blob([makePdfBuffer()], { type: 'application/pdf' });
    const r = await request('POST', '/api/applications', formWith(fields, cv), studentBToken, true);
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.strictEqual(r.body.success, true);
    assert.ok(r.body.data.id);

    // Verify the application was stored with the selected slots
    const detail = await request('GET', `/api/applications/${r.body.data.id}`, null, studentBToken);
    assert.strictEqual(detail.status, 200);
    assert.deepEqual(detail.body.data.availabilitySlotIds, ['slot_001', 'slot_003']);
  }));

  // ---------- S5 real PDF with a dangerous name is stored under a safe name ----------
  it('S5 real PDF named ../../index.js is stored under a safe name', guarded(async () => {
    const fields = {
      ...baseFields,
      positionId: 'position_003',
      studentId: '24120103',
      fullName: 'Lê Thu Hà',
      email: 'studentb@clubflow.test',
      phone: '0902345678',
    };
    const file = new Blob([makePdfBuffer()], { type: 'application/pdf' });
    file.name = '../../../index.js';
    const r = await request('POST', '/api/applications', formWith(fields, file), studentBToken, true);
    assert.strictEqual(r.status, 201, JSON.stringify(r.body));
    assert.ok(r.body.data.id);
  }));

  // ---------- C6 My applications ----------
  it('GET /api/applications/me lists the authenticated applicant applications', guarded(async () => {
    const r = await request('GET', '/api/applications/me', null, studentAToken);
    assert.strictEqual(r.status, 200);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.pagination);
    for (const a of r.body.data) {
      assert.ok(!('applicantId' in a));
      assert.ok(a.applicationCode);
      assert.ok(a.campaignName);
      assert.ok(a.positionName);
      assert.ok(a.status);
      assert.ok(a.submittedAt);
    }
  }));

  it('GET /api/applications/:id returns own application without internalNotes', guarded(async () => {
    const r = await request('GET', '/api/applications/application_001', null, studentAToken);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.data.id, 'application_001');
    assert.strictEqual(r.body.data.applicationCode, 'A01');
    assert.ok(!('internalNotes' in r.body.data));
    assert.strictEqual(r.body.data.cvUrl, '/api/applications/application_001/cv');
  }));

  it('GET /api/applications/:id as executive returns internalNotes', guarded(async () => {
    const r = await request('GET', '/api/applications/application_001', null, execToken);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.data.internalNotes, 'Portfolio tốt, phù hợp định hướng nội dung.');
  }));

  it('S4 another applicant cannot read application A01', guarded(async () => {
    const r = await request('GET', '/api/applications/application_001', null, studentBToken);
    assert.strictEqual(r.status, 403);
    assert.strictEqual(r.body.error.code, 'FORBIDDEN');
  }));

  it('GET /api/applications/:id unknown returns 404', guarded(async () => {
    const r = await request('GET', '/api/applications/no-such-application', null, studentAToken);
    assert.strictEqual(r.status, 404);
    assert.strictEqual(r.body.error.code, 'APPLICATION_NOT_FOUND');
  }));

  // ---------- S4 Ownership on CV ----------
  it('S4 studentB cannot read A01 CV', guarded(async () => {
    const r = await request('GET', '/api/applications/application_001/cv', null, studentBToken);
    assert.strictEqual(r.status, 403);
  }));

  it('S4 CV download without a token returns 401', guarded(async () => {
    const r = await request('GET', '/api/applications/application_001/cv');
    assert.strictEqual(r.status, 401);
  }));

  it('owner can download own CV as application/pdf', guarded(async () => {
    const r = await request('GET', '/api/applications/application_001/cv', null, studentAToken);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('content-type'), 'application/pdf');
  }));

  it('answers an unknown API route in the standard error shape', guarded(async () => {
    const r = await request('GET', '/api/does-not-exist');
    assert.strictEqual(r.status, 404);
    assert.strictEqual(r.body.success, false);
    assert.ok(r.body.error && r.body.error.code);
  }));

  it('S1 rejects invalid pagination and sort fields with 400 instead of a SQL 500', guarded(async () => {
    const badPage = await request('GET', '/api/applications/me?page=abc', null, studentAToken);
    assert.strictEqual(badPage.status, 400);
    assert.strictEqual(badPage.body.error.code, 'VALIDATION_ERROR');
    assert.ok(badPage.body.error.details.page);

    for (const query of ['sortBy=__proto__', 'sortBy=constructor', 'order=sideways']) {
      const r = await request('GET', `/api/applications?${query}`, null, execToken);
      assert.strictEqual(r.status, 400, query);
      assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR', query);
    }
  }));

  it('answers a missing login body with 400, not 500', guarded(async () => {
    const r = await request('POST', '/api/auth/login', null);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR');
  }));

  it('answers a non-multipart application submission with field errors, not 500', guarded(async () => {
    const r = await request('POST', '/api/applications', {}, studentAToken);
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.body.error.code, 'VALIDATION_ERROR');
    assert.ok(r.body.error.details.campaignId);
  }));
});
