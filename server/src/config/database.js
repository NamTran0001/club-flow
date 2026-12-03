import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env from project root: ClubFlow/.env
dotenv.config({
  path: path.resolve(__dirname, '../../../.env'),
});

let pool = null;

export function initDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  if (pool) return pool;

  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    application_name: 'clubflow-server',
  });

  pool.on('error', (err) => {
    console.error('Unexpected database pool error:', err.message);
  });

  return pool;
}

export function getPool() {
  if (!pool) {
    throw new Error('Database pool is not initialized. Call initDatabase() first.');
  }
  return pool;
}

export async function closeDatabase() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
