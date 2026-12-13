import mongoose from 'mongoose';
import { CONFIG } from './config.js';

// MongoDB is optional. Without MONGODB_URI, or if the connection fails,
// the app logs one warning and keeps running without saving history.

// Fail fast instead of queueing queries while disconnected.
mongoose.set('bufferCommands', false);

let connectionFailed = false;

export async function connectDb() {
  if (!CONFIG.MONGODB_URI) {
    console.warn('MongoDB disabled: MONGODB_URI is not set. Assessments will not be saved.');
    return;
  }

  try {
    await mongoose.connect(CONFIG.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('MongoDB: connected');
    // Build indexes now (including the 30-day TTL index). Automatic index
    // creation can't run at startup because buffering is off.
    await mongoose.connection.syncIndexes().catch((err) => {
      console.warn(`MongoDB: could not create indexes (${err.message})`);
    });
    // Log errors that happen later, after the initial connection.
    mongoose.connection.on('error', (err) => {
      console.error(`MongoDB error: ${err.message}`);
    });
  } catch (err) {
    connectionFailed = true;
    console.warn(`MongoDB unavailable (${err.message}). Continuing without saving assessments.`);
  }
}

/** @returns {'connected' | 'disabled' | 'error'} */
export function getDbStatus() {
  if (!CONFIG.MONGODB_URI) return 'disabled';
  if (mongoose.connection.readyState === 1 && !connectionFailed) return 'connected';
  return 'error';
}

export function isDbConnected() {
  return getDbStatus() === 'connected';
}

export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
