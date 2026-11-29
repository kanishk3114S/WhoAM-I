import mongoose from 'mongoose';
import { env } from './env.js';

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) {
    return;
  }

  mongoose.connection.on('connected', () => {
    console.info('[db] MongoDB connection established.');
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] MongoDB disconnected.');
  });

  mongoose.connection.on('error', (error) => {
    console.error('[db] MongoDB connection error:', error.message);
  });

  listenersRegistered = true;
}

export function getDatabaseStatus() {
  if (!env.mongodbUri) {
    return 'not_configured';
  }

  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'disconnected';
  }
}

export async function connectDB() {
  if (!env.mongodbUri) {
    console.warn(
      '[db] Database is not configured: MONGODB_URI is empty. Server is running without MongoDB.'
    );
    return { connected: false, status: 'not_configured' };
  }

  registerConnectionListeners();

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return { connected: true, status: getDatabaseStatus() };
  } catch (error) {
    console.error(
      `[db] Failed to connect to MongoDB (${error.name}): ${error.message}`
    );
    return { connected: false, status: getDatabaseStatus(), error: error.message };
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
