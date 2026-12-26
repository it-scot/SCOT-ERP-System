import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { EmploymentStatus } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { verifySharedSecretHeader } from '../common/guards/internal-access.guard';
import { getEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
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

  constructor(private readonly prisma: PrismaService) {}

  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('join')
  async join(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: JoinNotificationsDto,
  ) {
    const auth = (client.handshake.auth ?? {}) as Record<string, unknown>;
    const providedSecret =
      typeof auth.apiSecret === 'string'
        ? auth.apiSecret
        : typeof client.handshake.headers['x-api-secret'] === 'string'
          ? client.handshake.headers['x-api-secret']
          : undefined;
    try {
      verifySharedSecretHeader(providedSecret);
    } catch {
      return { ok: false, error: 'Unauthorized' };
    }

    const handshakeActorId =
      typeof auth.actorUserId === 'string' ? auth.actorUserId.trim() : '';
    const userId =
      typeof body?.userId === 'string' ? body.userId.trim() : '';
    if (
      !userId ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(userId) ||
      !handshakeActorId ||
      handshakeActorId !== userId
    ) {
      return { ok: false, error: 'Forbidden' };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (
      !user ||
      user.status === EmploymentStatus.RESIGNED ||
      user.status === EmploymentStatus.TERMINATED ||
      user.status === EmploymentStatus.DISMISSED
    ) {
      return { ok: false, error: 'Unauthorized' };
    }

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
    const auth = (client.handshake.auth ?? {}) as Record<string, unknown>;
    const providedSecret =
      typeof auth.apiSecret === 'string'
        ? auth.apiSecret
        : typeof client.handshake.headers['x-api-secret'] === 'string'
          ? client.handshake.headers['x-api-secret']
          : undefined;
    try {
      verifySharedSecretHeader(providedSecret);
    } catch {
      client.disconnect(true);
      return;
    }
    client.on('error', (error: unknown) => {
      const message = error instanceof Error ? error.message : 'socket error';
      this.logger.warn(`Notification socket error: ${message}`);
    });
  }
}
