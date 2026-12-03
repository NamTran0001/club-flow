import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { hashPassword, comparePassword } from '../../src/services/auth.service.js';

describe('Password hashing (S2: no plaintext passwords)', () => {
  it('hashes a password and never stores it as plaintext', async () => {
    const hash = await hashPassword('exec-demo');
    assert.ok(typeof hash === 'string' && hash.length > 0);
    assert.notStrictEqual(hash, 'exec-demo');
    assert.ok(hash.startsWith('$2b$') || hash.startsWith('$2a$'));
  });

  it('verifies a correct password', async () => {
    const hash = await hashPassword('studenta-demo');
    assert.ok(await comparePassword('studenta-demo', hash));
  });

  it('rejects a wrong password', async () => {
    const hash = await hashPassword('studenta-demo');
    assert.ok(!(await comparePassword('wrong-password', hash)));
  });
});
