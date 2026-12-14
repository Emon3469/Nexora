import type { Socket } from 'socket.io';
import type { ProjectKeyPayload } from '../common/request.types';

export interface RealtimeSocketData {
  projectId?: string;
  role?: ProjectKeyPayload['role'];
}

export type RealtimeSocket = Socket<
  Record<string, never>,
  Record<string, (...args: any[]) => void>,
  Record<string, never>,
  RealtimeSocketData
>;
