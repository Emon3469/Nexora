import { NexoraClient } from './client';

export function createClient(
  projectUrl: string,
  apiKey: string,
): NexoraClient {
  return new NexoraClient(projectUrl, apiKey);
}

export { NexoraClient } from './client';
export { QueryBuilder, NexoraDb } from './database';
export type { QueryResult } from './database';
export { NexoraRealtime } from './Websocket';
export type { RealtimeCallback } from './Websocket';
export { NexoraStorage } from './storage';
export { NexoraAuth } from './auth';