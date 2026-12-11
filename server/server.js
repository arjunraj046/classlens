import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { env } from './src/config/env.js';
import { connectDb, disconnectDb } from './src/config/db.js';
import { createApp } from './src/app.js';

await removeLeftoverTempFiles();

// Start listening right away; the database connects in the background
// and the app works without it.
const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`ClassLens server listening on port ${env.PORT} (${env.NODE_ENV})`);
});

// Large recordings on slow connections can take a while to upload; Node's
// default 5-minute request timeout would cut them off.
server.requestTimeout = 60 * 60 * 1000;

connectDb();

// Uploads and audio from a previous run that crashed or was killed mid-assessment.
// Nothing is running yet at start-up, so every ClassLens temp file is a leftover.
async function removeLeftoverTempFiles() {
  try {
    const dir = os.tmpdir();
    const files = (await fs.readdir(dir)).filter((f) => f.startsWith('classlens-'));
    await Promise.all(files.map((f) => fs.rm(path.join(dir, f), { force: true })));
    if (files.length) console.log(`Removed ${files.length} leftover temp file(s)`);
  } catch (err) {
    console.warn(`Could not clean the temp folder (${err.name})`);
  }
}

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await disconnectDb();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
