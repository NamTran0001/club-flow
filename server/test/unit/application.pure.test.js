import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  applicationCode,
  wordCount,
  isPdfBuffer,
  safeStorageName,
} from '../../src/services/application.service.js';

describe('Application service pure helpers (C5, S5)', () => {
  it('derives application codes from ids', () => {
    assert.strictEqual(applicationCode('application_001'), 'A01');
    assert.strictEqual(applicationCode('application_009'), 'A09');
    assert.strictEqual(applicationCode('application_101'), 'A101');
  });

  it('counts words in a motivation statement', () => {
    assert.strictEqual(wordCount('Em muốn tham gia câu lạc bộ.'), 7);
    assert.strictEqual(wordCount('  multiple   spaces   '), 2);
    assert.strictEqual(wordCount(''), 0);
  });

  it('identifies real PDFs by magic bytes, not name or MIME', () => {
    assert.ok(isPdfBuffer(Buffer.from('%PDF-1.4 fake content', 'latin1')));
    assert.ok(!isPdfBuffer(Buffer.from('<html>...</html>', 'utf8')));
    assert.ok(!isPdfBuffer(Buffer.from('', 'utf8')));
    assert.ok(!isPdfBuffer(null));
  });

  it('generates safe storage names with no path traversal', () => {
    const name = safeStorageName();
    assert.ok(/^[0-9a-f]{24}\.pdf$/.test(name));
    assert.ok(!name.includes('..'));
    assert.ok(!name.includes('/'));

    const name2 = safeStorageName();
    assert.notStrictEqual(name, name2);
  });
});
