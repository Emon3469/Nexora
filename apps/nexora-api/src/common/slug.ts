import { randomBytes } from 'crypto';
import slugify from 'slugify';

/** URL-safe slug with a short random suffix, e.g. `acme-org-1a2b3c`. */
export function generateSlug(name: string): string {
  const base = slugify(name, { lower: true, strict: true }) || 'item';
  const suffix = randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}
