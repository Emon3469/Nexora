import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import type { RealtimeEvent } from '@nexora/types';
import { TriggerService } from './trigger.service';

// The Neon driver needs a WebSocket implementation for LISTEN/NOTIFY sessions.
neonConfig.webSocketConstructor = ws;

type NotifyCallback = (event: RealtimeEvent) => void;

interface Listener {
  client: Client;
  callbacks: Set<NotifyCallback>;
}

@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private listeners = new Map<string, Listener>();
  /** Connections still being opened, so concurrent subscribes share one. */
  private pending = new Map<string, Promise<Listener>>();

  constructor(private readonly configService: ConfigService) {}

  /** LISTEN needs a direct (non-pooled) connection. */
  private getListenConnectionString(): string {
    const url =
      this.configService.get<string>('REALTIME_DATABASE_URL') ||
      this.configService.get<string>('DATABASE_URL');
    if (!url) {
      throw new Error('DATABASE_URL is not configured');
    }
    let clean = url.replace('-pooler', '').trim();
    clean = clean.replace(/([?&])(sslmode|channel_binding)=[^&]*/g, '$1');
    clean = clean.replace(/[?&]+$/, '').replace(/\?&+/, '?').replace(/&&+/g, '&');
    return clean;
  }

  private async openListener(channel: string): Promise<Listener> {
    const client = new Client({
      connectionString: this.getListenConnectionString(),
    });

    await client.connect();

    const listener: Listener = { client, callbacks: new Set() };

    client.on('notification', (msg) => {
      if (msg.channel !== channel || !msg.payload) return;
      try {
        const event = JSON.parse(msg.payload) as RealtimeEvent;
        listener.callbacks.forEach((cb) => cb(event));
      } catch {
        // malformed payload - ignore
      }
    });

    client.on('error', (err) => {
      this.logger.error(`Realtime connection error on ${channel}: ${err.message}`);
    });

    await client.query(`LISTEN "${channel}"`);
    return listener;
  }

  async subscribe(
    projectId: string,
    tableName: string,
    callback: NotifyCallback,
  ): Promise<void> {
    const channel = TriggerService.channelName(projectId, tableName);

    const existing = this.listeners.get(channel);
    if (existing) {
      existing.callbacks.add(callback);
      return;
    }

    let pending = this.pending.get(channel);
    if (!pending) {
      pending = this.openListener(channel);
      this.pending.set(channel, pending);
    }

    try {
      const listener = await pending;
      listener.callbacks.add(callback);
      this.listeners.set(channel, listener);
    } finally {
      this.pending.delete(channel);
    }
  }

  unsubscribe(
    projectId: string,
    tableName: string,
    callback: NotifyCallback,
  ): void {
    const channel = TriggerService.channelName(projectId, tableName);
    const entry = this.listeners.get(channel);
    if (!entry) return;

    entry.callbacks.delete(callback);

    if (entry.callbacks.size === 0) {
      this.listeners.delete(channel);
      void entry.client
        .query(`UNLISTEN "${channel}"`)
        .catch(() => undefined)
        .finally(() => {
          void entry.client.end().catch(() => undefined);
        });
    }
  }

  async onModuleDestroy() {
    await Promise.allSettled(
      [...this.listeners.values()].map(({ client }) => client.end()),
    );
    this.listeners.clear();
  }
}
