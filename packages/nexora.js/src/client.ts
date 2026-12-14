import { NexoraDb } from './database';
import { NexoraRealtime } from './Websocket';
import { NexoraStorage } from './storage';
import { NexoraAuth } from './auth';

export class NexoraClient {
  readonly db: NexoraDb;
  readonly realtime: NexoraRealtime;
  readonly storage: NexoraStorage;
  readonly auth: NexoraAuth;

  constructor(
    private projectUrl: string,
    private apiKey: string,
  ) {
    this.db = new NexoraDb(projectUrl, apiKey);
    this.realtime = new NexoraRealtime(projectUrl, apiKey);
    this.storage = new NexoraStorage(projectUrl, apiKey);
    this.auth = new NexoraAuth(projectUrl);
  }

  from<T = Record<string, unknown>>(table: string) {
    return this.db.from<T>(table);
  }
}