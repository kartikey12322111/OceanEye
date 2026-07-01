import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

/**
 * Token helpers shared by the auth flow.
 *
 * Two kinds of tokens live here:
 *  - JWTs (access + refresh) used for stateless authentication.
 *  - Opaque random tokens (password-reset, email-verification) that are emailed
 *    to the user. We only ever store a SHA-256 *hash* of these, so a database
 *    leak does not hand an attacker working reset/verification links.
 */

/** Short-lived token sent on every authenticated request. */
export const signAccessToken = (userId: string): string =>
  jwt.sign({ userId, type: 'access' }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as SignOptions);

/** Long-lived token used only to obtain new access tokens. */
export const signRefreshToken = (userId: string): string =>
  jwt.sign({ userId, type: 'refresh' }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn,
  } as SignOptions);

export const verifyAccessToken = (token: string): { userId: string } =>
  jwt.verify(token, env.jwtSecret) as { userId: string };

export const verifyRefreshToken = (token: string): { userId: string } =>
  jwt.verify(token, env.jwtRefreshSecret) as { userId: string };

/**
 * Generate an opaque token pair: the raw value to email to the user, and the
 * SHA-256 hash to persist. Never store the raw value.
 */
export const createOpaqueToken = (): { raw: string; hash: string } => {
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = hashToken(raw);
  return { raw, hash };
};

/** Hash a token (refresh / reset / verification) for at-rest storage & lookup. */
export const hashToken = (raw: string): string =>
  crypto.createHash('sha256').update(raw).digest('hex');
