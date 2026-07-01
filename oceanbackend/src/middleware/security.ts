import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import { CorsOptions } from 'cors';
import { env } from '../config/env';

/**
 * Helmet sets a sane baseline of security-related HTTP headers
 * (HSTS, X-Content-Type-Options, frameguard, etc.). We relax
 * cross-origin-resource-policy so uploaded images can be embedded by the
 * separately-hosted frontend.
 */
export const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

/**
 * CORS allowlist. In development (no origins configured) we allow any origin so
 * local tooling works; in production we only allow explicitly configured ones.
 */
export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (curl, server-to-server) which send no origin.
    if (!origin) return callback(null, true);
    if (env.allowedOrigins.length === 0) {
      // No allowlist configured: permissive in dev, but never in production.
      if (!env.isProduction) return callback(null, true);
      return callback(new Error('CORS: no allowed origins configured'));
    }
    if (env.allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
};

/**
 * Strips keys containing `$` or `.` from request payloads to prevent operator
 * injection into MongoDB queries (NoSQL injection).
 */
export const mongoSanitizeMiddleware = mongoSanitize({ replaceWith: '_' });

/** Generic limiter for the whole API: protects against scraping / abuse. */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' },
});

/** Strict limiter for auth endpoints: blunts credential-stuffing / brute force. */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: 'Too many authentication attempts, please try again later.' },
});

/**
 * Sets a `Cache-Control` header so browsers/CDNs may serve read-heavy GET
 * responses (analytics, government alerts, news) from cache for a short window.
 * Only applied to GETs; mutating verbs always bypass the cache.
 */
export const cacheControl =
  (seconds: number) =>
  (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    if (req.method === 'GET') {
      res.set('Cache-Control', `public, max-age=${seconds}, stale-while-revalidate=${seconds}`);
    } else {
      res.set('Cache-Control', 'no-store');
    }
    next();
  };
