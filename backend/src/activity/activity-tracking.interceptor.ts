import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { ActivityService } from './activity.service';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ACTOR_FIELDS = [
  'actorUserId',
  'userId',
  'senderId',
  'createdById',
  'uploadedById',
] as const;

@Injectable()
export class ActivityTrackingInterceptor implements NestInterceptor {
  constructor(private readonly activity: ActivityService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<{
      method?: string;
      originalUrl?: string;
      url?: string;
      headers?: Record<string, string | string[] | undefined>;
      actor?: { id?: string };
      body?: unknown;
      query?: unknown;
    }>();
    const method = request.method?.toUpperCase() ?? '';
    const url = request.originalUrl ?? request.url ?? '';
    if (!WRITE_METHODS.has(method) || this.shouldSkip(url)) {
      return next.handle();
    }
    const headerActor = request.headers?.['x-actor-user-id'];
    const headerActorId = Array.isArray(headerActor)
      ? headerActor[0]?.trim()
      : typeof headerActor === 'string'
        ? headerActor.trim()
        : undefined;
    const verifiedHeaderId =
      headerActorId && /^[A-Za-z0-9_-]{1,64}$/.test(headerActorId)
        ? headerActorId
        : undefined;
    const actorUserId =
      request.actor?.id ??
      verifiedHeaderId ??
      this.readActorId(request.body) ??
      this.readActorId(request.query);
    if (!actorUserId) return next.handle();
    return next.handle().pipe(
      tap({
        next: () => {
          void this.activity.recordAction(actorUserId, url);
        },
      }),
    );
  }

  private shouldSkip(url: string) {
    const path = url.split('?')[0] ?? '';
    return (
      /\/activity(\/|$)/.test(path) ||
      /\/health(\/|$)/.test(path) ||
      /\/onboarding\/public\//.test(path)
    );
  }

  private readActorId(source: unknown): string | undefined {
    if (!source || typeof source !== 'object') return undefined;
    const record = source as Record<string, unknown>;
    for (const field of ACTOR_FIELDS) {
      const value = record[field];
      if (
        typeof value === 'string' &&
        /^[A-Za-z0-9_-]{1,64}$/.test(value.trim())
      ) {
        return value.trim();
      }
    }
    return undefined;
  }
}
