import type { NextFunction, Request, Response } from 'express';
import { createRouteHandler } from 'uploadthing/express';
import { storageRouter } from './uploadthing';

let handler: ReturnType<typeof createRouteHandler> | null = null;

/**
 * Forwards the request to UploadThing's express router. The router is mounted
 * at "/", so the URL is rewritten for the call and restored afterwards.
 */
export function forwardToUploadThing(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  handler ??= createRouteHandler({ router: storageRouter });

  const originalUrl = req.url;
  const queryIndex = originalUrl.indexOf('?');
  const query = queryIndex >= 0 ? originalUrl.slice(queryIndex) : '';
  req.url = `/${query}`;

  handler(req, res, (err?: unknown) => {
    req.url = originalUrl;
    if (err) next(err);
  });
}
