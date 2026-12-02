import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  signAccessToken,
  verifyAccessToken,
  getJwtSecret,
  decodeTokenUnsafe,
} from '../../src/utils/jwt.js';
import jwt from 'jsonwebtoken';

function env(key, value) {
  const previous = process.env[key];
  process.env[key] = value;
  return () => {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  };
}

describe('JWT utility (S2: no secret in code; sign/verify)', () => {
  it('getJwtSecret throws when JWT_SECRET is missing', () => {
    const restore = env('JWT_SECRET', '');
    assert.throws(() => getJwtSecret(), /JWT_SECRET/);
    restore();
  });

  it('signs a token with sub and role claims and an expiration <= 24h', () => {
    const restore = env('JWT_SECRET', 'test-secret-do-not-use-in-production');
    try {
      const token = signAccessToken({ sub: 'u-studentA', role: 'APPLICANT' });
      assert.strictEqual(typeof token, 'string');
      const parts = token.split('.');
      assert.strictEqual(parts.length, 3);
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      assert.strictEqual(payload.sub, 'u-studentA');
      assert.strictEqual(payload.role, 'APPLICANT');
      assert.ok(payload.exp, 'token must have an exp claim');
      const maxExpiry = Date.now() / 1000 + 24 * 60 * 60 + 60;
      assert.ok(payload.exp <= maxExpiry, 'exp must not exceed 24 hours');
    } finally {
      restore();
    }
  });

  it('verifies a valid token', () => {
    const restore = env('JWT_SECRET', 'test-secret-do-not-use-in-production');
    try {
      const token = signAccessToken({ sub: 'u-exec', role: 'EXECUTIVE' });
      const payload = verifyAccessToken(token);
      assert.strictEqual(payload.sub, 'u-exec');
    } finally {
      restore();
    }
  });

  it('rejects a token signed with a different secret', () => {
    const restoreA = env('JWT_SECRET', 'secret-one');
    try {
      const token = signAccessToken({ sub: 'u-exec', role: 'EXECUTIVE' });
      process.env.JWT_SECRET = 'secret-two';
      assert.throws(() => verifyAccessToken(token));
    } finally {
      restoreA();
    }
  });

  it('rejects an alg:none token', () => {
    const restore = env('JWT_SECRET', 'test-secret-do-not-use-in-production');
    try {
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ sub: 'u-exec', role: 'EXECUTIVE' })).toString('base64url');
      const noneToken = `${header}.${payload}.`;
      assert.throws(() => verifyAccessToken(noneToken));
    } finally {
      restore();
    }
  });

  it('rejects a tampered payload', () => {
    const restore = env('JWT_SECRET', 'test-secret-do-not-use-in-production');
    try {
      const token = signAccessToken({ sub: 'u-studentA', role: 'APPLICANT' });
      const parts = token.split('.');
      const fakePayload = Buffer.from(JSON.stringify({ sub: 'u-exec', role: 'EXECUTIVE' })).toString('base64url');
      const tampered = `${parts[0]}.${fakePayload}.${parts[2]}`;
      assert.throws(() => verifyAccessToken(tampered));
    } finally {
      restore();
    }
  });

  it('rejects an expired token', () => {
    const restore = env('JWT_SECRET', 'test-secret-do-not-use-in-production');
    try {
      const token = jwt.sign({ sub: 'u-studentA', role: 'APPLICANT', exp: 1 }, process.env.JWT_SECRET);
      assert.throws(() => verifyAccessToken(token), /expired|invalid/);
    } finally {
      restore();
    }
  });

  it('decodeTokenUnsafe does not verify signature', () => {
    const restore = env('JWT_SECRET', 'test-secret-do-not-use-in-production');
    try {
      const token = signAccessToken({ sub: 'u-studentA', role: 'APPLICANT' });
      const decoded = decodeTokenUnsafe(token);
      assert.strictEqual(decoded.sub, 'u-studentA');
    } finally {
      restore();
    }
  });
});
