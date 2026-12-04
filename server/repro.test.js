import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './src/app.js';
import { initDatabase, closeDatabase } from './src/config/database.js';

const SERVER_ROOT = path.resolve('.');

console.log('1. initDatabase');
initDatabase();
console.log('2. seed');
execFileSync(process.execPath, ['scripts/seed.js'], { cwd: SERVER_ROOT, env: { ...process.env }, stdio: 'inherit' });
console.log('3. createServer + listen');
const server = createServer(app);
await new Promise((resolve, reject) => {
  server.listen(0, '127.0.0.1', resolve);
  server.on('error', reject);
  setTimeout(() => reject(new Error('listen timeout')), 5000);
});
const port = server.address().port;
console.log('4. listening on', port);
console.log('5. login fetch');
const res = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'exec@clubflow.test', password: 'exec-demo' }),
});
const data = await res.json();
console.log('login status', res.status, JSON.stringify(data).slice(0, 200));
console.log('6. close');
server.close();
await closeDatabase();
console.log('7. DONE');
