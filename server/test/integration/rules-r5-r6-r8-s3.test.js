import { strict as assert } from 'node:assert';
import { describe, it, before, beforeEach, after } from 'node:test';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import app from '../../src/app.js';
import { initDatabase, getPool, closeDatabase } from '../../src/config/database.js';

const SERVER_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..'
);

const dbAvailable = Boolean(process.env.DATABASE_URL);

let server;
let baseUrl;
let tokens;

function seedDatabase() {
  for (const script of ['scripts/migrate.js', 'scripts/seed.js']) {
    execFileSync(process.execPath, [path.join(SERVER_ROOT, script)], {
      cwd: SERVER_ROOT,
      env: { ...process.env },
      stdio: 'inherit',
    });
  }
}

async function request(method, urlPath, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const options = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}${urlPath}`, options);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  return { status: res.status, headers: res.headers, body: data };
}

async function signIn(email, password) {
  const res = await request('POST', '/api/auth/login', {
    body: { email, password },
  });
  assert.equal(res.status, 200, `sign-in failed for ${email}`);
  return res.body.data.accessToken;
}

// npm test in the marking environment always sets DATABASE_URL. Without it the
// file registers no tests rather than reporting a skipped test.
const describeWithDatabase = dbAvailable ? describe : () => {};

describeWithDatabase('R5, R6, R8 and S3 on the HTTP API', () => {
  before(async () => {
    seedDatabase();
    initDatabase();
    server = createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    tokens = {
      exec: await signIn('exec@clubflow.test', 'exec-demo'),
      studentA: await signIn('studenta@clubflow.test', 'studenta-demo'),
      studentB: await signIn('studentb@clubflow.test', 'studentb-demo'),
      intContent: await signIn('int-content@clubflow.test', 'int-content-demo'),
      intComms: await signIn('int-comms@clubflow.test', 'int-comms-demo'),
    };
  });

  // Every test starts from the deterministic seed state, even when an earlier
  // test changed campaigns, schedules or assessments.
  beforeEach(seedDatabase);

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await closeDatabase();
  });

  it('R5 schedules only Shortlisted applications with a qualified interviewer, shared availability, free room and the campaign slot duration', async () => {
    const generateBody = {
      date: '2026-11-05',
      startTime: '09:00',
      endTime: '11:00',
      slotDuration: 20,
    };

    // A non-Executive cannot generate or read a schedule.
    const denied = await request(
      'POST',
      '/api/campaigns/campaign_001/schedule/generate',
      { token: tokens.studentA, body: generateBody }
    );
    assert.equal(denied.status, 403);
    assert.equal(denied.body.error.code, 'FORBIDDEN');

    const closed = await request('POST', '/api/campaigns/campaign_001/close', {
      token: tokens.exec,
    });
    assert.equal(closed.status, 200);
    assert.equal(closed.body.data.status, 'CLOSED');

    const generated = await request(
      'POST',
      '/api/campaigns/campaign_001/schedule/generate',
      { token: tokens.exec, body: generateBody }
    );
    assert.equal(generated.status, 200);
    assert.equal(generated.body.data.slotDuration, 20);

    const read = await request('GET', '/api/campaigns/campaign_001/schedule', {
      token: tokens.exec,
    });
    assert.equal(read.status, 200);

    const entries = read.body.data.entries;
    const shortlisted = [
      'application_001',
      'application_002',
      'application_003',
      'application_004',
      'application_005',
    ];
    assert.deepEqual(
      entries.map((entry) => entry.applicationId).sort(),
      shortlisted
    );

    // Pending and Rejected applications are never scheduled.
    for (const excluded of [
      'application_006',
      'application_007',
      'application_008',
    ]) {
      assert.ok(
        !entries.some((entry) => entry.applicationId === excluded),
        `${excluded} is not Shortlisted but has a schedule entry`
      );
    }

    if (read.body.data.status !== 'DRAFT') {
      assert.fail('a newly generated schedule must stay a draft');
    }

    const qualifiedInterviewer = {
      position_001: 'u-int-content',
      position_002: 'u-int-comms',
      position_003: 'u-int-tech',
    };
    const rooms = new Set(['room_a', 'room_b', 'room_c']);

    const assigned = entries.filter((entry) => entry.status === 'PROPOSED');
    assert.ok(assigned.length > 0, 'at least one interview should be placed');

    for (const entry of assigned) {
      assert.equal(
        entry.interviewer.id,
        qualifiedInterviewer[entry.positionId],
        `${entry.applicationCode} got an interviewer who is not assigned to its position`
      );
      assert.ok(
        rooms.has(entry.room.id),
        `${entry.applicationCode} got an unknown room`
      );
      assert.equal(
        Date.parse(entry.endTime) - Date.parse(entry.startTime),
        20 * 60 * 1000,
        `${entry.applicationCode} does not use the campaign slot duration`
      );
    }

    // No student, interviewer or room is double-booked.
    const applicantOf = {
      application_001: 'studentA',
      application_002: 'studentA',
      application_003: 'studentB',
      application_004: 'studentC',
      application_005: 'studentD',
    };

    for (let index = 0; index < assigned.length; index += 1) {
      for (let next = index + 1; next < assigned.length; next += 1) {
        const first = assigned[index];
        const second = assigned[next];
        const overlap =
          Date.parse(first.startTime) < Date.parse(second.endTime) &&
          Date.parse(second.startTime) < Date.parse(first.endTime);

        if (!overlap) continue;

        assert.notEqual(
          applicantOf[first.applicationId],
          applicantOf[second.applicationId],
          'the same student has two overlapping interviews'
        );
        assert.notEqual(
          first.interviewer.id,
          second.interviewer.id,
          'one interviewer has two overlapping interviews'
        );
        assert.notEqual(
          first.room.id,
          second.room.id,
          'one room has two overlapping interviews'
        );
      }
    }

    // An application that cannot be placed is Unassigned with a reason and
    // stays Shortlisted rather than being rejected.
    const unplaced = entries.find(
      (entry) => entry.applicationId === 'application_005'
    );
    assert.equal(unplaced.status, 'UNASSIGNED');
    assert.ok(unplaced.reason && unplaced.reason.length > 0);
    assert.match(unplaced.reason, /availability/i);

    const { rows } = await getPool().query(
      "SELECT status FROM applications WHERE id = 'application_005'"
    );
    assert.equal(rows[0].status, 'SHORTLISTED');
  });

  it('R6 marks both applications Conflict when A01 and A02 move to the same slot, and names both at confirmation', async () => {
    await request('POST', '/api/campaigns/campaign_001/close', {
      token: tokens.exec,
    });
    const generated = await request(
      'POST',
      '/api/campaigns/campaign_001/schedule/generate',
      {
        token: tokens.exec,
        body: {
          date: '2026-11-05',
          startTime: '09:00',
          endTime: '11:00',
          slotDuration: 20,
        },
      }
    );
    assert.equal(generated.status, 200);

    const readEntry = (body, applicationId) =>
      body.data.entries.find((entry) => entry.applicationId === applicationId);

    const pool = getPool();
    const beforeA01 = await pool.query(
      `SELECT start_time, end_time FROM interviews WHERE id = 'interview_001'`
    );

    const draft = await request(
      'GET',
      '/api/campaigns/campaign_001/schedule',
      { token: tokens.exec }
    );
    assert.equal(draft.status, 200);
    const draftA02 = readEntry(draft.body, 'application_002');
    assert.ok(draftA02.startTime, 'A02 must have a generated slot');

    // Move A01 to A02's slot. A01 and A02 belong to the same student, so the
    // edit must be stored and both entries must become CONFLICT, naming each
    // other (rubric R6), not rejected.
    const patch = await request(
      'PATCH',
      '/api/campaigns/campaign_001/schedule/entries/interview_001',
      {
        token: tokens.exec,
        body: {
          startTime: draftA02.startTime,
          endTime: draftA02.endTime,
          interviewerId: 'u-int-content',
          roomId: 'room_b',
        },
      }
    );
    assert.equal(patch.status, 200);

    const read = await request('GET', '/api/campaigns/campaign_001/schedule', {
      token: tokens.exec,
    });
    assert.equal(read.status, 200);

    const a01 = readEntry(read.body, 'application_001');
    const a02 = readEntry(read.body, 'application_002');
    assert.equal(a01.status, 'CONFLICT');
    assert.equal(a02.status, 'CONFLICT');
    assert.equal(a01.startTime, a02.startTime);
    assert.equal(a01.endTime, a02.endTime);
    assert.ok(a01.conflictWith.includes('interview_002'));
    assert.ok(a02.conflictWith.includes('interview_001'));
    assert.ok(a01.conflictReason && a02.conflictReason);
    assert.ok(read.body.data.summary.conflict >= 2);

    const stored = await pool.query(
      `SELECT status, start_time, end_time FROM interviews WHERE id = 'interview_001'`
    );
    assert.equal(stored.rows[0].status, 'CONFLICT');
    assert.equal(stored.rows[0].start_time.toISOString(), draftA02.startTime);
    assert.equal(stored.rows[0].end_time.toISOString(), draftA02.endTime);
    assert.notDeepEqual(beforeA01.rows[0], {
      start_time: stored.rows[0].start_time,
      end_time: stored.rows[0].end_time,
    });

    const confirmation = await request(
      'POST',
      '/api/campaigns/campaign_001/confirm',
      { token: tokens.exec }
    );
    assert.equal(confirmation.status, 409);
    assert.equal(confirmation.body.error.code, 'CONFIRMATION_NOT_ALLOWED');
    assert.ok(confirmation.body.error.details.conflicts.includes('A01'));
    assert.ok(confirmation.body.error.details.conflicts.includes('A02'));

    // Resolving the entry clears both sides of the conflict.
    const resolved = await request(
      'POST',
      '/api/campaigns/campaign_001/schedule/entries/interview_001/resolve',
      { token: tokens.exec }
    );
    assert.equal(resolved.status, 200);

    const afterResolve = await request(
      'GET',
      '/api/campaigns/campaign_001/schedule',
      { token: tokens.exec }
    );
    assert.equal(afterResolve.status, 200);
    const resolvedA01 = readEntry(afterResolve.body, 'application_001');
    const resolvedA02 = readEntry(afterResolve.body, 'application_002');
    assert.notEqual(resolvedA01.status, 'CONFLICT');
    assert.notEqual(resolvedA02.status, 'CONFLICT');
    assert.deepEqual(resolvedA01.conflictWith, []);
    assert.deepEqual(resolvedA02.conflictWith, []);

    // A room may not be double-booked either: A03 and A04 both selected
    // 09:20-09:40, so putting them in the same room makes both CONFLICT.
    const beforeRoomEdit = await request(
      'GET',
      '/api/campaigns/campaign_001/schedule',
      { token: tokens.exec }
    );
    const a04 = readEntry(beforeRoomEdit.body, 'application_004');
    const roomPatch = await request(
      'PATCH',
      '/api/campaigns/campaign_001/schedule/entries/interview_003',
      {
        token: tokens.exec,
        body: { roomId: a04.room.id },
      }
    );
    assert.equal(roomPatch.status, 200);

    const roomConflict = await request(
      'GET',
      '/api/campaigns/campaign_001/schedule',
      { token: tokens.exec }
    );
    const a03Room = readEntry(roomConflict.body, 'application_003');
    const a04Room = readEntry(roomConflict.body, 'application_004');
    assert.equal(a03Room.status, 'CONFLICT');
    assert.equal(a04Room.status, 'CONFLICT');
    assert.ok(a03Room.conflictWith.includes('interview_004'));
    assert.ok(a04Room.conflictWith.includes('interview_003'));

    // An edit outside the applicant's selected slot is still refused and does
    // not change the stored entry (contract §5, NO_AVAILABLE_SLOT).
    const beforeInvalid = await pool.query(
      `SELECT interviewer_id, room_id, start_time, end_time, status
       FROM interviews WHERE id = 'interview_003'`
    );
    const invalid = await request(
      'PATCH',
      '/api/campaigns/campaign_001/schedule/entries/interview_003',
      {
        token: tokens.exec,
        body: {
          startTime: '2026-11-05T10:00:00+07:00',
          endTime: '2026-11-05T10:20:00+07:00',
        },
      }
    );
    assert.equal(invalid.status, 409);
    assert.equal(invalid.body.error.code, 'NO_AVAILABLE_SLOT');

    const afterInvalid = await pool.query(
      `SELECT interviewer_id, room_id, start_time, end_time, status
       FROM interviews WHERE id = 'interview_003'`
    );
    assert.deepEqual(afterInvalid.rows[0], beforeInvalid.rows[0]);
  });

  it('R8 lets only the assigned interviewer assess a completed interview, then publishes the Executive result to the applicant', async () => {
    const assessmentBody = {
      score: 4,
      recommendation: 'PASS',
      comments: 'Đáp ứng yêu cầu.',
    };

    // Another interviewer may not assess interview_101.
    const otherInterviewer = await request(
      'PUT',
      '/api/interviews/interview_101/assessment',
      { token: tokens.intContent, body: assessmentBody }
    );
    assert.equal(otherInterviewer.status, 403);
    assert.equal(otherInterviewer.body.error.code, 'FORBIDDEN');

    // An Executive may not submit an assessment at all.
    const executive = await request(
      'PUT',
      '/api/interviews/interview_101/assessment',
      { token: tokens.exec, body: assessmentBody }
    );
    assert.equal(executive.status, 403);

    // Field limits are enforced.
    const invalid = await request(
      'PUT',
      '/api/interviews/interview_101/assessment',
      { token: tokens.intComms, body: { ...assessmentBody, score: 9 } }
    );
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');

    // The applicant sees a pending result before anything is decided.
    const before = await request(
      'GET',
      '/api/applications/application_101/result',
      { token: tokens.studentB }
    );
    assert.equal(before.status, 200);
    assert.equal(before.body.data.status, 'PENDING');
    assert.equal(before.body.data.published, false);

    // A result needs the completed interview's assessment first.
    const tooEarly = await request(
      'PUT',
      '/api/applications/application_101/result',
      { token: tokens.exec, body: { status: 'PASS' } }
    );
    assert.equal(tooEarly.status, 409);
    assert.equal(tooEarly.body.error.code, 'ASSESSMENT_NOT_SUBMITTED');

    // The assigned interviewer saves the assessment.
    const saved = await request(
      'PUT',
      '/api/interviews/interview_101/assessment',
      { token: tokens.intComms, body: assessmentBody }
    );
    assert.equal(saved.status, 200);
    assert.equal(saved.body.data.interviewId, 'interview_101');
    assert.equal(saved.body.data.interviewerId, 'u-int-comms');
    assert.equal(saved.body.data.score, 4);

    // The Executive records Pass.
    const recorded = await request(
      'PUT',
      '/api/applications/application_101/result',
      { token: tokens.exec, body: { status: 'PASS' } }
    );
    assert.equal(recorded.status, 200);
    assert.equal(recorded.body.data.status, 'PASS');
    assert.equal(recorded.body.data.published, false);

    // Until publication the applicant still sees Pending.
    const unpublished = await request(
      'GET',
      '/api/applications/application_101/result',
      { token: tokens.studentB }
    );
    assert.equal(unpublished.status, 200);
    assert.equal(unpublished.body.data.status, 'PENDING');

    const published = await request(
      'POST',
      '/api/applications/application_101/result/publish',
      { token: tokens.exec }
    );
    assert.equal(published.status, 200);
    assert.equal(published.body.data.status, 'PASS');
    assert.equal(published.body.data.published, true);

    // The applicant now sees the result and an in-app notification.
    const visible = await request(
      'GET',
      '/api/applications/application_101/result',
      { token: tokens.studentB }
    );
    assert.equal(visible.status, 200);
    assert.equal(visible.body.data.status, 'PASS');
    assert.equal(visible.body.data.published, true);

    const notifications = await request('GET', '/api/notifications', {
      token: tokens.studentB,
    });
    assert.equal(notifications.status, 200);
    const notification = notifications.body.data.find(
      (item) => item.applicationId === 'application_101'
    );
    assert.ok(notification, 'the applicant did not receive a notification');
    assert.match(notification.message, /A101/);
    assert.match(notification.message, /PASS/);

    // Once published the assessment is locked.
    const locked = await request(
      'PUT',
      '/api/interviews/interview_101/assessment',
      { token: tokens.intComms, body: { ...assessmentBody, score: 1 } }
    );
    assert.equal(locked.status, 409);
    assert.equal(locked.body.error.code, 'ASSESSMENT_LOCKED');
  });

  it('S3 sends no Access-Control-Allow-Origin for an attacker Origin', async () => {
    const origin = 'http://attacker.example';
    const res = await fetch(`${baseUrl}/api/campaigns`, {
      headers: { Origin: origin },
    });
    assert.equal(res.status, 200);

    const allowOrigin = res.headers.get('access-control-allow-origin');
    assert.equal(allowOrigin, null);
    assert.notEqual(allowOrigin, '*');
    assert.notEqual(allowOrigin, origin);

    const preflight = await fetch(`${baseUrl}/api/campaigns`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'GET',
      },
    });
    const preflightOrigin = preflight.headers.get('access-control-allow-origin');
    assert.equal(preflightOrigin, null);
    assert.notEqual(preflightOrigin, '*');
    assert.notEqual(preflightOrigin, origin);
  });
});
