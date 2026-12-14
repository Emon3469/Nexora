import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { REALTIME_EVENTS, PROJECT_KEY_ROLES } from '@nexora/constants';
import type { RealtimeEvent } from '@nexora/types';
import { RealtimeService } from './realtime.service';
import type { ProjectKeyPayload } from '../common/request.types';
import type { RealtimeSocket } from './realtime-socket.types';

type SocketCallbackEntry = {
  projectId: string;
  tableName: string;
  callback: (event: RealtimeEvent) => void;
};

const VALID_ROLES: string[] = Object.values(PROJECT_KEY_ROLES);
const TABLE_NAME = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * Socket.IO namespace `/realtime`. Clients authenticate with a project API
 * key (`auth: { token }`), then emit `subscribe` / `unsubscribe` with a table name.
 * The SDK runs on customer sites, so any origin may connect (no cookies are used).
 */
@WebSocketGateway({
  namespace: '/realtime',
  cors: { origin: true },
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private socketCallbacks = new Map<string, SocketCallbackEntry[]>();

  constructor(
    private readonly realtimeService: RealtimeService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  handleConnection(client: RealtimeSocket) {
    const token = (client.handshake.auth as { token?: unknown })?.token;

    if (typeof token !== 'string' || !token) {
      client.emit(REALTIME_EVENTS.ERROR, 'Missing API key');
      client.disconnect();
      return;
    }

    try {
      const payload = this.jwtService.verify<ProjectKeyPayload>(token, {
        secret: this.configService.getOrThrow<string>('PROJECT_JWT_SECRET'),
      });

      if (!payload.projectId || !VALID_ROLES.includes(payload.role)) {
        throw new Error('Invalid key role');
      }

      client.data.projectId = payload.projectId;
      client.data.role = payload.role;
    } catch {
      client.emit(REALTIME_EVENTS.ERROR, 'Invalid API key');
      client.disconnect();
    }
  }

  handleDisconnect(client: RealtimeSocket) {
    const callbacks = this.socketCallbacks.get(client.id) ?? [];
    for (const { projectId, tableName, callback } of callbacks) {
      this.realtimeService.unsubscribe(projectId, tableName, callback);
    }
    this.socketCallbacks.delete(client.id);
  }

  @SubscribeMessage(REALTIME_EVENTS.SUBSCRIBE)
  async handleSubscribe(
    @ConnectedSocket() client: RealtimeSocket,
    @MessageBody() tableName: unknown,
  ) {
    const projectId = client.data.projectId;
    const table = typeof tableName === 'string' ? tableName.trim() : '';
    if (!projectId || !TABLE_NAME.test(table)) {
      client.emit(REALTIME_EVENTS.ERROR, 'Invalid table name');
      return;
    }

    const existing = this.socketCallbacks.get(client.id) ?? [];
    if (
      existing.some((e) => e.projectId === projectId && e.tableName === table)
    ) {
      return;
    }

    // Each socket gets its own callback and only it receives the event,
    // so two clients on the same table do not get every event twice.
    const callback = (event: RealtimeEvent) => {
      client.emit(REALTIME_EVENTS.EVENT, event);
    };

    try {
      await this.realtimeService.subscribe(projectId, table, callback);
    } catch {
      client.emit(REALTIME_EVENTS.ERROR, `Could not subscribe to ${table}`);
      return;
    }

    // The socket may have disconnected while we were connecting to Postgres.
    if (client.disconnected) {
      this.realtimeService.unsubscribe(projectId, table, callback);
      return;
    }

    existing.push({ projectId, tableName: table, callback });
    this.socketCallbacks.set(client.id, existing);
  }

  @SubscribeMessage(REALTIME_EVENTS.UNSUBSCRIBE)
  handleUnsubscribe(
    @ConnectedSocket() client: RealtimeSocket,
    @MessageBody() tableName: unknown,
  ) {
    const projectId = client.data.projectId;
    const table = typeof tableName === 'string' ? tableName.trim() : '';
    if (!projectId || !table) return;

    const callbacks = this.socketCallbacks.get(client.id) ?? [];
    const entry = callbacks.find(
      (c) => c.projectId === projectId && c.tableName === table,
    );

    if (entry) {
      this.realtimeService.unsubscribe(projectId, table, entry.callback);
      this.socketCallbacks.set(
        client.id,
        callbacks.filter((c) => c !== entry),
      );
    }
  }
}
