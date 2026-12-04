#!/usr/bin/env node
// ClubFlow Express server entry point.
// Loads configuration, validates required secrets, connects to PostgreSQL
// through DATABASE_URL, then starts listening on PORT.
import dotenv from 'dotenv';
import app from './app.js';
import { initDatabase, closeDatabase } from './config/database.js';
import { getJwtSecret } from './utils/jwt.js';
import { getEffectiveApplicationTime } from './config/application-clock.js';

// Load server/.env (copy of .env.example) when present.
dotenv.config();

// S2: JWT_SECRET is required. The server refuses to start without it — no
// insecure fallback such as process.env.JWT_SECRET || 'secret'.
getJwtSecret();
getEffectiveApplicationTime();

const PORT = Number(process.env.PORT || 3001);
const server = app.listen(PORT, '0.0.0.0', async () => {
  try {
    initDatabase();
    console.log(
      `ClubFlow API listening on http://0.0.0.0:${PORT} (ENV: ${process.env.NODE_ENV || 'development'})`
    );
  } catch (error) {
    console.error('Failed to initialize database:', error.message);
    server.close(() => process.exit(1));
  }
});

const shutdown = async (signal) => {
  console.log(`Received ${signal}, shutting down...`);
  server.close(async () => {
    await closeDatabase();
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
