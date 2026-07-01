/**
 * Retry + caching helpers shared by every external-API integration
 * (OpenWeather, NOAA, USGS, RSS, Reddit, Nominatim, Nodemailer).
 *
 * The goal is consistent resilience: transient upstream failures are retried
 * with exponential backoff + jitter, and the most recent good response can be
 * served as a stale fallback when an upstream is fully unavailable.
 */

export interface RetryOptions {
  /** Maximum number of attempts (including the first). Default: 3. */
  retries?: number;
  /** Base delay in ms for the first backoff. Default: 500. */
  baseDelayMs?: number;
  /** Upper bound on any single backoff delay. Default: 8000. */
  maxDelayMs?: number;
  /** Label used in log messages so failures are traceable. */
  label?: string;
  /**
   * Decide whether a given error is worth retrying. By default network errors,
   * timeouts and 5xx / 429 responses are retried; 4xx (other than 429) are not.
   */
  shouldRetry?: (error: any) => boolean;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Default retry predicate: retry on connection problems, timeouts, rate limits
 * (429) and server errors (5xx). Client errors (4xx) are treated as permanent.
 */
export const isRetryableError = (error: any): boolean => {
  // Axios / node network-level failures have no HTTP status.
  const code = error?.code;
  if (
    code === 'ECONNABORTED' || // axios timeout
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ECONNREFUSED'
  ) {
    return true;
  }

  const status = error?.response?.status;
  if (typeof status === 'number') {
    return status === 429 || status >= 500;
  }

  // No status and no recognized code: assume transient (e.g. fetch TypeError).
  return status === undefined;
};

/**
 * Run `fn`, retrying on transient failures with exponential backoff + jitter.
 * Throws the last error if every attempt fails.
 */
export const withRetry = async <T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> => {
  const {
    retries = 3,
    baseDelayMs = 500,
    maxDelayMs = 8000,
    label = 'operation',
    shouldRetry = isRetryableError,
  } = options;

  let lastError: any;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      const isLastAttempt = attempt === retries;
      if (isLastAttempt || !shouldRetry(error)) {
        if (!isLastAttempt) {
          console.warn(`[retry] ${label}: non-retryable error, giving up:`, error?.message || error);
        }
        throw error;
      }

      // Exponential backoff with full jitter, capped at maxDelayMs.
      const expDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const delay = Math.round(Math.random() * expDelay);
      console.warn(
        `[retry] ${label}: attempt ${attempt}/${retries} failed (${error?.message || error}); ` +
          `retrying in ${delay}ms`
      );
      await sleep(delay);
    }
  }

  throw lastError;
};

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Tiny in-memory TTL cache used to provide a "last known good" fallback for
 * external data. Survives only for the process lifetime, which is exactly what
 * we want for short-lived upstream outages.
 */
export class StaleCache<T> {
  private store = new Map<string, CacheEntry<T>>();

  constructor(private ttlMs: number) {}

  /** Store a fresh value under `key`. */
  set(key: string, value: T): void {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  /** Return the value only if it is still within its TTL. */
  getFresh(key: string): T | undefined {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      return entry.value;
    }
    return undefined;
  }

  /** Return the value ignoring TTL — the stale fallback. */
  getStale(key: string): T | undefined {
    return this.store.get(key)?.value;
  }
}
