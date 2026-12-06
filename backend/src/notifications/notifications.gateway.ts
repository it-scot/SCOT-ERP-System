import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { getEnv } from '../config/env';
import { JoinNotificationsDto } from './dto/join-notifications.dto';
import { userRoom } from './notifications.realtime';

export type LiveNotification = {
  id: string;
  userId: string;
  createdAt: Date | string;
};

function notificationCorsOrigins(): string[] {
  try {
    return getEnv().corsOrigins;
  } catch {
    return ['http://localhost:3000'];
  }
}

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: notificationCorsOrigins(),
    credentials: true,
  },
})
export class NotificationsGateway implements OnGatewayConnection {
  private readonly logger = new Logger(NotificationsGateway.name);

  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('join')
  join(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: JoinNotificationsDto,
  ) {
    const userId = body.userId.trim();
    for (const room of client.rooms) {
      if (room.startsWith('user:')) {
        void client.leave(room);
      }
    }
    void client.join(userRoom(userId));
    return { ok: true };
  }

  emitToUsers(userIds: Iterable<string>, event: string, payload: unknown) {
    if (!this.server) return;
    for (const userId of new Set(userIds)) {
      if (!userId) continue;
      this.server.to(userRoom(userId)).emit(event, payload);
    }
  }

  emitCreated(notification: LiveNotification) {
    if (!this.server) return;
    const createdAt =
      notification.createdAt instanceof Date
        ? notification.createdAt.toISOString()
        : notification.createdAt;
    this.server.to(userRoom(notification.userId)).emit('notification.created', {
      ...notification,
      createdAt,
    });
  }

  handleConnection(client: Socket) {
    client.on('error', (error: unknown) => {
      const message = error instanceof Error ? error.message : 'socket error';
      this.logger.warn(`Notification socket error: ${message}`);
    });
  }
}
