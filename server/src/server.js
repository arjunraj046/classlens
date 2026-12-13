import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { CONFIG } from './config/config.js';
import { connectDb, disconnectDb } from './config/db.config.js';
import { responseError } from './helper/response.helper.js';
import apiRoutes from './routes/index.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

await removeLeftoverTempFiles();

const app = express();

app.disable('x-powered-by');
// In production the app sits behind one nginx proxy; trust its X-Forwarded-For
// so req.ip is the visitor's address (used by the password brute-force guard).
app.set('trust proxy', 1);
app.use(express.json());

app.use('/api', apiRoutes);

// Unknown API routes return JSON, not the React app.
app.use('/api', (req, res) => responseError(res, 404, 'Not found'));

// In production, serve the built React app and fall back to index.html
// so client-side routes work on refresh. In development, Vite serves the client.
if (CONFIG.NODE_ENV === 'production') {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Central error handler: return a generic message, log only the error message.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`Request error: ${err.message}`);
  responseError(res, err.status || 500, 'Something went wrong');
});

// Start listening right away; the database connects in the background
// and the app works without it.
const server = app.listen(CONFIG.PORT, () => {
  console.log(`ClassLens server listening on port ${CONFIG.PORT} (${CONFIG.NODE_ENV})`);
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
