import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { authorizeRoles } from '../../src/middleware/role.middleware.js';

describe('Role-based authorization middleware', () => {
  it('calls next when the user has an allowed role', () => {
    const mw = authorizeRoles('APPLICANT', 'EXECUTIVE');
    const req = { user: { id: 'u-studentA', role: 'APPLICANT' } };
    let nextCalled = false;
    mw(req, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
    assert.ok(nextCalled);
  });

  it('returns 403 when the role is insufficient', () => {
    const mw = authorizeRoles('EXECUTIVE');
    const req = { user: { id: 'u-studentA', role: 'APPLICANT' } };
    const res = {
      status: (code) => {
        assert.strictEqual(code, 403);
        return { json: (body) => {
          assert.strictEqual(body.success, false);
          assert.strictEqual(body.error.code, 'FORBIDDEN');
        }};
      },
    };
    mw(req, res, () => assert.fail('should not call next'));
  });

  it('returns 401 when there is no authenticated user', () => {
    const mw = authorizeRoles('EXECUTIVE');
    const req = {};
    const res = {
      status: (code) => {
        assert.strictEqual(code, 401);
        return { json: () => {} };
      },
    };
    mw(req, res, () => assert.fail('should not call next'));
  });
});
