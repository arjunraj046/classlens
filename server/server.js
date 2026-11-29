import { env } from './src/config/env.js';
import { connectDb, disconnectDb } from './src/config/db.js';
import { createApp } from './src/app.js';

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

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await disconnectDb();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
