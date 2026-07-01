import { Request, Response, NextFunction } from 'express';

/**
 * Defense-in-depth XSS mitigation for *stored* content.
 *
 * React escapes output by default, but we don't want to persist hostile markup
 * in the database in the first place (it could be rendered by other clients,
 * emails, or admin tools that don't escape). This strips the dangerous bits out
 * of every incoming string field before controllers ever see it.
 *
 *  - removes <script>/<style> blocks entirely
 *  - strips any remaining HTML tags
 *  - neutralizes `javascript:` URIs and inline `on*=` event handlers
 */
const stripHtml = (value: string): string =>
  value
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();

const sanitizeValue = (value: any): any => {
  if (typeof value === 'string') return stripHtml(value);
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      value[key] = sanitizeValue(value[key]);
    }
    return value;
  }
  return value;
};

export const sanitizeBody = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  next();
};
