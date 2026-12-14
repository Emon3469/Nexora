/**
 * Origins allowed to call the dashboard API with cookies.
 * CORS_ORIGIN may hold a comma separated list; falls back to WEB_URL.
 */
export function getDashboardOrigins(): string[] {
  const raw =
    process.env.CORS_ORIGIN ?? process.env.WEB_URL ?? 'http://localhost:3001';
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Public project endpoints (`/api/projects/...`) are called by the nexora-js
 * SDK from any site with an API key, so they allow every origin but never
 * send cookies.
 */
export function isPublicProjectPath(path: string | undefined): boolean {
  return !!path && path.startsWith('/api/projects/');
}
