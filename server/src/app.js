import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // In production the app sits behind one nginx proxy; trust its X-Forwarded-For
  // so req.ip is the visitor's address (used by the password brute-force guard).
  app.set('trust proxy', 1);
  app.use(express.json());

  app.use('/api', apiRoutes);

  // Unknown API routes return JSON, not the React app.
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // In production, serve the built React app and fall back to index.html
  // so client-side routes work on refresh. In development, Vite serves the client.
  if (env.NODE_ENV === 'production') {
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
    res.status(err.status || 500).json({ error: 'Something went wrong' });
  });

  return app;
}
