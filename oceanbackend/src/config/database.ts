import mongoose from 'mongoose';
import { withRetry } from '../utils/retry';

// Log connection lifecycle so transient Atlas drops are visible. Mongoose's
// driver auto-reconnects on its own once the initial connection succeeds.
let listenersBound = false;
const bindConnectionListeners = (): void => {
  if (listenersBound) return;
  listenersBound = true;

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected — driver will attempt to reconnect');
  });
  mongoose.connection.on('reconnected', () => {
    console.log('MongoDB reconnected');
  });
  mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', err?.message || err);
  });
};

export const connectDatabase = async (): Promise<void> => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/oceanguard';
  bindConnectionListeners();

  try {
    // Retry the initial connection with backoff so a brief Atlas/network blip
    // at boot doesn't kill the process. serverSelectionTimeout keeps each
    // attempt bounded.
    await withRetry(
      () => mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 }),
      { label: 'MongoDB connect', retries: 5, baseDelayMs: 1000, maxDelayMs: 15000, shouldRetry: () => true }
    );
    console.log('MongoDB connected ');
  } catch (error) {
    console.error('MongoDB connection failed after retries:', error);
    process.exit(1);
  }
};

