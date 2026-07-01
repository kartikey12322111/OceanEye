import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Centralized, validated environment configuration.
 *
 * Secrets must never fall back to a hard-coded default in production. In
 * development we allow a clearly-labelled insecure default so the app can boot,
 * but we warn loudly. In production a missing secret is a fatal misconfiguration.
 */
function requireSecret(key: string, devFallback: string): string {
  const value = process.env[key];
  if (value && value.trim().length > 0) {
    return value;
  }
  if (isProduction) {
    // Fail fast: refuse to start with a guessable secret in production.
    console.error(`FATAL: required environment variable ${key} is not set.`);
    process.exit(1);
  }
  console.warn(
    `WARNING: ${key} is not set. Using an INSECURE development default. ` +
      `Set ${key} in your .env before deploying.`
  );
  return devFallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: parseInt(process.env.PORT || '3000', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/oceanguard',
  jwtSecret: requireSecret('JWT_SECRET', 'dev-insecure-secret-change-me'),
  // Short-lived access token. The refresh token (below) is used to mint new ones.
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  // Refresh tokens are signed with a *separate* secret so a leaked access-token
  // secret can't be used to forge long-lived refresh tokens (and vice-versa).
  jwtRefreshSecret: requireSecret(
    'JWT_REFRESH_SECRET',
    'dev-insecure-refresh-secret-change-me'
  ),
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  // Public URL of the frontend, used to build links inside emails
  // (password reset, email verification).
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, ''),
  // Comma-separated list of allowed origins for CORS. Falls back to the single
  // FRONTEND_URL, then to localhost dev origins.
  allowedOrigins: (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
} as const;
