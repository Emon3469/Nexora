import { io, type Socket } from 'socket.io-client';
import { REALTIME_EVENTS } from '@nexora/constants';
import type { RealtimeEvent } from '@nexora/types';

export type RealtimeCallback = (event: RealtimeEvent) => void;

/** The API serves Socket.IO on the `/realtime` namespace of its origin. */
function getRealtimeSocketUrl(projectUrl: string): string {
  return `${new URL(projectUrl).origin}/realtime`;
}

export class NexoraRealtime {
  private socket: Socket | null = null;
  private callbacks = new Map<string, Set<RealtimeCallback>>();

  constructor(
    private projectUrl: string,
    private apiKey: string,
  ) {}

  private connect(): Socket {
    // Reuse the socket while it is still connecting too, not only once connected.
    if (this.socket) return this.socket;

    const socket = io(getRealtimeSocketUrl(this.projectUrl), {
      auth: { token: this.apiKey },
      transports: ['websocket', 'polling'],
    });

    // (Re)subscribe to every table on connect and after each reconnect.
    socket.on('connect', () => {
      for (const table of this.callbacks.keys()) {
        socket.emit(REALTIME_EVENTS.SUBSCRIBE, table);
      }
    });

    socket.on(REALTIME_EVENTS.EVENT, (event: RealtimeEvent) => {
      this.callbacks.get(event.table)?.forEach((cb) => cb(event));
    });

    socket.on(REALTIME_EVENTS.ERROR, (msg: string) => {
      console.error('[nexora-js] realtime error:', msg);
    });

    this.socket = socket;
    return socket;
  }

  subscribe(table: string, callback: RealtimeCallback): () => void {
    const socket = this.connect();

    let handlers = this.callbacks.get(table);
    if (!handlers) {
      handlers = new Set();
      this.callbacks.set(table, handlers);
      // If not connected yet, the 'connect' handler subscribes for us.
      if (socket.connected) socket.emit(REALTIME_EVENTS.SUBSCRIBE, table);
    }

    handlers.add(callback);
    return () => this.unsubscribe(table, callback);
  }

  /** Removes one callback, or every callback for the table when none is given. */
  unsubscribe(table: string, callback?: RealtimeCallback): void {
    const handlers = this.callbacks.get(table);
    if (!handlers) return;

    if (callback) handlers.delete(callback);

    if (!callback || handlers.size === 0) {
      this.callbacks.delete(table);
      this.socket?.emit(REALTIME_EVENTS.UNSUBSCRIBE, table);
    }
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.callbacks.clear();
  }
}
